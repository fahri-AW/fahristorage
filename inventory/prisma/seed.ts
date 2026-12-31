import "dotenv/config";
import { PrismaClient, Role } from "@prisma/client";
import bcrypt from "bcryptjs";
const prisma = new PrismaClient();

async function main() {
  const password = process.env.SEED_ADMIN_PASSWORD;
  const email = process.env.SEED_ADMIN_EMAIL;
  if (!password || !email) throw new Error("Isi SEED_ADMIN_EMAIL dan SEED_ADMIN_PASSWORD untuk membuat admin demo.");
  const hash = await bcrypt.hash(password, 12);
  await prisma.user.upsert({ where: { email }, update: {}, create: { name: "Administrator", email, passwordHash: hash, role: Role.SUPER_ADMIN } });
  const [unit, category] = await Promise.all([
    prisma.unit.upsert({ where: { code: "PCS" }, update: {}, create: { code: "PCS", name: "Pcs" } }),
    prisma.category.upsert({ where: { name: "Umum" }, update: {}, create: { name: "Umum" } })
  ]);
  const warehouse = await prisma.warehouse.upsert({ where: { code: "GDG-01" }, update: {}, create: { code: "GDG-01", name: "Gudang Utama" } });
  const existing = await prisma.product.findUnique({ where: { sku: "SKU-001" } });
  if (!existing) {
    const product = await prisma.product.create({ data: { sku: "SKU-001", name: "Produk Contoh", categoryId: category.id, unitId: unit.id, buyPrice: 15000, sellPrice: 20000, reorderPoint: 10 } });
    await prisma.stock.create({ data: { productId: product.id, warehouseId: warehouse.id, quantity: 48 } });
  }
}
main().finally(() => prisma.$disconnect());
