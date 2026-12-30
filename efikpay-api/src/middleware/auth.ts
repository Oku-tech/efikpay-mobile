import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const JWT_SECRET = process.env.JWT_SECRET || "dev_efikpay_change_in_production";

export interface AuthRequest extends Request {
  user?: {
    id: string;
    email: string;
  };
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Missing authorization token" });
  }

  try {
    const token = header.slice(7);
    const payload = jwt.verify(token, JWT_SECRET) as { sub: string; email: string };
    req.user = { id: payload.sub, email: payload.email };
    return next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}

export async function requireTransactionPin(req: AuthRequest, res: Response, next: NextFunction) {
  const pin = req.body?.pin as string | undefined;
  if (!pin || !/^\d{4}$/.test(pin)) {
    return res.status(400).json({ error: "Valid 4-digit transaction PIN is required" });
  }

  const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
  if (!user || !user.pinHash) {
    return res.status(403).json({ error: "Please set a transaction PIN before transacting" });
  }

  const valid = await bcrypt.compare(pin, user.pinHash);
  if (!valid) {
    return res.status(403).json({ error: "Incorrect transaction PIN" });
  }

  return next();
}
