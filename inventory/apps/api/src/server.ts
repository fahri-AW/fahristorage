import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { PrismaClient } from "@prisma/client";
import authRouter from "./routes/auth.js";
import inventoryRouter from "./routes/inventory.js";
import { authenticate } from "./middleware/auth.js";

const app = express();
export const prisma = new PrismaClient();
app.disable("x-powered-by");
app.use(helmet());
app.use(cors({ origin: process.env.WEB_ORIGIN, credentials: true }));
app.use(express.json({ limit: "1mb" }));
app.use("/api/auth", rateLimit({ windowMs: 15 * 60 * 1000, limit: 30 }), authRouter);
app.get("/api/health", (_req, res) => res.json({ ok: true, service: "inventory-api" }));
app.use("/api", authenticate, inventoryRouter);
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  res.status(500).json({ error: "Terjadi kesalahan pada server." });
});
const port = Number(process.env.PORT || 4000);
app.listen(port, () => console.log(`Inventory API berjalan pada port ${port}`));
