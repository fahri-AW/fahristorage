import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { z } from "zod";

export type SessionUser = { id: string; role: "SUPER_ADMIN" | "WAREHOUSE_MANAGER" | "WAREHOUSE_STAFF" | "AUDITOR" };
declare global { namespace Express { interface Request { user?: SessionUser } } }

export function authenticate(req: Request, res: Response, next: NextFunction) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, "");
  if (!token) return res.status(401).json({ error: "Autentikasi diperlukan." });
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET || "") as SessionUser;
    next();
  } catch { return res.status(401).json({ error: "Sesi tidak valid atau kedaluwarsa." }); }
}

export const allow = (...roles: SessionUser["role"][]) => (req: Request, res: Response, next: NextFunction) => {
  if (!req.user || !roles.includes(req.user.role)) return res.status(403).json({ error: "Anda tidak memiliki izin." });
  next();
};
export const idSchema = z.string().min(1).max(64);
