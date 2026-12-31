import { Router } from "express";
import { z } from "zod";
import { Prisma, MovementType } from "@prisma/client";
import { prisma } from "../server.js";
import { allow } from "../middleware/auth.js";

const router = Router();
const movementSchema = z.object({
  productId: z.string().min(1), warehouseId: z.string().min(1),
  quantity: z.number().int().positive().max(100000000),
  type: z.enum(["IN", "OUT"]), note: z.string().max(500).optional(),
  unitCost: z.number().nonnegative().optional()
});
const canManage = allow("SUPER_ADMIN", "WAREHOUSE_MANAGER");
const canTransact = allow("SUPER_ADMIN", "WAREHOUSE_MANAGER", "WAREHOUSE_STAFF");

router.get("/dashboard", async (_req, res) => {
  const [products, stock, lowStock, recent, todayIn, todayOut, warehouses] = await Promise.all([
    prisma.product.count({ where: { active: true, deletedAt: null } }),
    prisma.stock.aggregate({ _sum: { quantity: true } }),
    prisma.$queryRaw<Array<{ productId: string; sku: string; name: string; quantity: number; reorderPoint: number }>>`
      SELECT p.id as "productId", p.sku, p.name, SUM(s.quantity)::int as quantity,
             p."reorderPoint" as "reorderPoint"
      FROM "Product" p JOIN "Stock" s ON s."productId"=p.id
      WHERE p."deletedAt" IS NULL AND p.active=true
      GROUP BY p.id HAVING SUM(s.quantity) <= p."reorderPoint"
      ORDER BY SUM(s.quantity) ASC LIMIT 8`,
    prisma.stockMovement.findMany({ take: 10, orderBy: { createdAt: "desc" }, include: { product: true, user: true } }),
    prisma.stockMovement.aggregate({ where: { type: "IN", createdAt: { gte: new Date(new Date().setHours(0,0,0,0)) } }, _sum: { quantity: true } }),
    prisma.stockMovement.aggregate({ where: { type: "OUT", createdAt: { gte: new Date(new Date().setHours(0,0,0,0)) } }, _sum: { quantity: true } }),
    prisma.warehouse.count({ where: { deletedAt: null } })
  ]);
  const valuation = await prisma.$queryRaw<Array<{ value: string }>>`
    SELECT COALESCE(SUM(s.quantity * p."buyPrice"),0)::text as value
    FROM "Stock" s JOIN "Product" p ON p.id=s."productId" WHERE p."deletedAt" IS NULL`;
  res.json({ products, units: stock._sum.quantity ?? 0, valuation: valuation[0]?.value ?? "0",
    lowStock, recent, todayIn: todayIn._sum.quantity ?? 0, todayOut: todayOut._sum.quantity ?? 0, warehouses });
});

router.get("/products", async (req, res) => {
  const q = String(req.query.q || "").trim();
  const products = await prisma.product.findMany({
    where: { deletedAt: null, ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { sku: { contains: q, mode: "insensitive" } }] } : {}) },
    include: { category: true, unit: true, stocks: { include: { warehouse: true } } },
    orderBy: { updatedAt: "desc" }, take: 200
  });
  res.json(products);
});

router.post("/products", canManage, async (req, res) => {
  const schema = z.object({ sku: z.string().min(2).max(40), barcode: z.string().max(80).optional(), name: z.string().min(2).max(160),
    categoryId: z.string(), unitId: z.string(), buyPrice: z.number().nonnegative(), sellPrice: z.number().nonnegative(),
    reorderPoint: z.number().int().nonnegative().default(0), description: z.string().max(1000).optional() });
  const input = schema.safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: "Data produk tidak valid.", details: input.error.flatten() });
  const product = await prisma.product.create({ data: { ...input.data, buyPrice: new Prisma.Decimal(input.data.buyPrice), sellPrice: new Prisma.Decimal(input.data.sellPrice) } });
  await prisma.auditLog.create({ data: { userId: req.user!.id, action: "CREATE", entity: "Product", entityId: product.id, afterData: product as Prisma.InputJsonValue } });
  res.status(201).json(product);
});

router.delete("/products/:id", canManage, async (req, res) => {
  const product = await prisma.product.update({ where: { id: req.params.id }, data: { deletedAt: new Date(), active: false } });
  await prisma.auditLog.create({ data: { userId: req.user!.id, action: "SOFT_DELETE", entity: "Product", entityId: product.id } });
  res.json({ ok: true });
});

router.get("/categories", async (_req, res) => res.json(await prisma.category.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" } })));
router.get("/units", async (_req, res) => res.json(await prisma.unit.findMany({ orderBy: { code: "asc" } })));
router.get("/warehouses", async (_req, res) => res.json(await prisma.warehouse.findMany({ where: { deletedAt: null }, include: { _count: { select: { stocks: true } } } })));
router.get("/suppliers", async (_req, res) => res.json(await prisma.supplier.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" } })));

router.post("/movements", canTransact, async (req, res) => {
  const parsed = movementSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Data transaksi tidak valid.", details: parsed.error.flatten() });
  const data = parsed.data;
  if (data.type === "OUT" && !["SUPER_ADMIN", "WAREHOUSE_MANAGER", "WAREHOUSE_STAFF"].includes(req.user!.role))
    return res.status(403).json({ error: "Tidak diizinkan." });

  try {
    const movement = await prisma.$transaction(async (tx) => {
      const product = await tx.product.findUnique({ where: { id: data.productId } });
      if (!product || product.deletedAt || !product.active) throw new Error("Produk tidak ditemukan atau tidak aktif.");
      const warehouse = await tx.warehouse.findUnique({ where: { id: data.warehouseId } });
      if (!warehouse || warehouse.deletedAt) throw new Error("Gudang tidak ditemukan.");
      await tx.stock.upsert({ where: { productId_warehouseId: { productId: data.productId, warehouseId: data.warehouseId } },
        create: { productId: data.productId, warehouseId: data.warehouseId, quantity: 0 }, update: {} });
      const stock = await tx.stock.findUniqueOrThrow({ where: { productId_warehouseId: { productId: data.productId, warehouseId: data.warehouseId } } });
      if (data.type === "OUT" && stock.quantity < data.quantity) throw new Error("Stok tidak mencukupi. Transaksi dibatalkan.");
      const nextQty = data.type === "IN" ? stock.quantity + data.quantity : stock.quantity - data.quantity;
      await tx.stock.update({ where: { id: stock.id }, data: { quantity: nextQty } });
      const sequence = await tx.stockMovement.count({ where: { reference: { startsWith: `${data.type}-${new Date().toISOString().slice(0,7).replace("-","")}-` } } });
      const reference = `${data.type}-${new Date().toISOString().slice(0,7).replace("-","")}-${String(sequence + 1).padStart(4,"0")}`;
      return tx.stockMovement.create({ data: {
        reference, type: data.type as MovementType, productId: data.productId, warehouseId: data.warehouseId,
        quantity: data.quantity, unitCost: data.unitCost == null ? undefined : new Prisma.Decimal(data.unitCost),
        note: data.note, userId: req.user!.id
      }, include: { product: true, user: true } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    await prisma.auditLog.create({ data: { userId: req.user!.id, action: data.type, entity: "StockMovement", entityId: movement.id, afterData: { reference: movement.reference, productId: data.productId, warehouseId: data.warehouseId, quantity: data.quantity, type: data.type, note: data.note } } });
    res.status(201).json(movement);
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : "Transaksi gagal." });
  }
});

router.get("/movements", async (req, res) => {
  const movements = await prisma.stockMovement.findMany({
    where: { ...(req.query.type ? { type: String(req.query.type) as MovementType } : {}) },
    include: { product: true, user: true }, orderBy: { createdAt: "desc" }, take: 200
  });
  res.json(movements);
});


router.get("/reports/stock-card/:productId", async (req, res) => {
  const from = req.query.from ? new Date(String(req.query.from)) : new Date(0);
  const to = req.query.to ? new Date(String(req.query.to)) : new Date();
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to)
    return res.status(400).json({ error: "Rentang tanggal tidak valid." });
  const warehouseId = req.query.warehouseId ? String(req.query.warehouseId) : undefined;
  const product = await prisma.product.findFirst({ where: { id: req.params.productId, deletedAt: null } });
  if (!product) return res.status(404).json({ error: "Produk tidak ditemukan." });
  const where = { productId: product.id, createdAt: { lte: to }, ...(warehouseId ? { warehouseId } : {}) };
  const opening = await prisma.stockMovement.aggregate({ where: { ...where, createdAt: { lt: from } }, _sum: { quantity: true } });
  const openingRows = await prisma.stockMovement.findMany({ where: { ...where, createdAt: { lt: from } }, select: { type: true, quantity: true } });
  const openingBalance = openingRows.reduce((sum, row) => sum + (["IN","RETURN_IN","TRANSFER_IN"].includes(row.type) ? row.quantity : -row.quantity), 0);
  const rows = await prisma.stockMovement.findMany({ where: { ...where, createdAt: { gte: from } }, include: { user: { select: { name: true } } }, orderBy: { createdAt: "asc" } });
  let balance = openingBalance;
  const movements = rows.map(row => {
    const incoming = ["IN","RETURN_IN","TRANSFER_IN"].includes(row.type) ? row.quantity : 0;
    const outgoing = ["OUT","RETURN_OUT","TRANSFER_OUT"].includes(row.type) ? row.quantity : 0;
    balance += incoming - outgoing;
    return { ...row, incoming, outgoing, balance };
  });
  res.json({ product, openingBalance, movements, closingBalance: balance });
});

router.get("/reports/low-stock", async (_req, res) => {
  const rows = await prisma.$queryRaw<Array<{ productId:string; sku:string; name:string; category:string; quantity:number; reorderPoint:number }>>`
    SELECT p.id as "productId",p.sku,p.name,c.name as category,
    COALESCE(SUM(s.quantity),0)::int as quantity,p."reorderPoint"
    FROM "Product" p JOIN "Category" c ON c.id=p."categoryId"
    LEFT JOIN "Stock" s ON s."productId"=p.id
    WHERE p.active=true AND p."deletedAt" IS NULL
    GROUP BY p.id,c.name HAVING COALESCE(SUM(s.quantity),0)<=p."reorderPoint"
    ORDER BY quantity ASC`;
  res.json(rows);
});

router.get("/reports/dead-stock", async (req, res) => {
  const days = Math.min(3650, Math.max(1, Number(req.query.days || 90)));
  if (!Number.isInteger(days)) return res.status(400).json({ error: "Jumlah hari tidak valid." });
  const cutoff = new Date(Date.now() - days * 86400000);
  const products = await prisma.product.findMany({
    where: { active: true, deletedAt: null, movements: { none: { createdAt: { gte: cutoff } } } },
    include: { category: true, stocks: true }, take: 500, orderBy: { name: "asc" }
  });
  res.json(products.map(p => ({ id:p.id,sku:p.sku,name:p.name,category:p.category.name,quantity:p.stocks.reduce((n,s)=>n+s.quantity,0),inactiveDays:days })));
});

router.get("/reports/expiring", async (req, res) => {
  const days = Math.min(365, Math.max(1, Number(req.query.days || 30)));
  const until = new Date(Date.now() + days * 86400000);
  const batches = await prisma.batch.findMany({ where: { expiresAt: { gte: new Date(), lte: until }, quantity: { gt: 0 } }, include: { product: true }, orderBy: { expiresAt: "asc" } });
  res.json(batches);
});

router.get("/audit-logs", allow("SUPER_ADMIN", "WAREHOUSE_MANAGER", "AUDITOR"), async (_req, res) => {
  res.json(await prisma.auditLog.findMany({ include: { user: { select: { name: true, email: true } } }, orderBy: { createdAt: "desc" }, take: 200 }));
});
export default router;
