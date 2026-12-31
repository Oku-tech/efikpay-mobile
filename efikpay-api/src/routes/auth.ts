import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { PrismaClient } from "@prisma/client";
import { walletNumber } from "../limits";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { JWT_SECRET } from "../runtimeConfig";

const router = Router();
const prisma = new PrismaClient();

const registerSchema = z.object({
  firstName: z.string().min(2),
  lastName: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(10).max(15),
  password: z.string().min(8),
  pin: z.string().regex(/^\d{4}$/, "PIN must be 4 digits"),
  accountType: z.enum(["PERSONAL", "MERCHANT"]).default("PERSONAL"),
  businessName: z.string().optional()
});

router.post("/register", async (req, res) => {
  try {
    const data = registerSchema.parse(req.body);
    data.phone = "0" + walletNumber(data.phone);
    const exists = await prisma.user.findFirst({
      where: { OR: [{ email: data.email.toLowerCase() }, { phone: data.phone }] }
    });
    if (exists) {
      return res.status(409).json({ error: "Email or phone already registered" });
    }

    const passwordHash = await bcrypt.hash(data.password, 12);
    const pinHash = await bcrypt.hash(data.pin, 12);

    const user = await prisma.user.create({
      data: {
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email.toLowerCase(),
        phone: data.phone,
        passwordHash,
        pinHash,
        accountType: data.accountType,
        businessName: data.businessName,
        wallet: { create: {} }
      }
    });

    const token = jwt.sign({ sub: user.id, email: user.email }, JWT_SECRET, { expiresIn: "7d" });

    return res.status(201).json({
      token,
      user: {
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        phone: user.phone,
        accountType: user.accountType,
        businessName: user.businessName,
        kycTier: user.kycTier
      }
    });
  } catch (err: any) {
    const status = err.name === "PartnerUnavailableError" ? 503 : 400;
    return res.status(status).json({ error: err.message || "Registration failed" });
  }
});

router.post("/login", async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: "Email and password are required" });
  }

  const user = await prisma.user.findUnique({ where: { email: String(email).toLowerCase() } });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({ error: "Invalid credentials" });
  }

  const token = jwt.sign({ sub: user.id, email: user.email }, JWT_SECRET, { expiresIn: "7d" });
  return res.json({
    token,
    user: {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      phone: user.phone,
      accountType: user.accountType,
      businessName: user.businessName,
      kycTier: user.kycTier
    }
  });
});

router.post("/kyc/upgrade", requireAuth, async (req: AuthRequest, res) => {
  try {
    const { provisionUserVirtualAccount } = await import("../services/ledgerService");
    const va = await provisionUserVirtualAccount({
      userId: req.user!.id,
      middleName: req.body?.middleName,
      bvn: req.body?.bvn,
      dob: req.body?.dob,
      gender: req.body?.gender,
      address: req.body?.address
    });
    return res.json({
      verified: true,
      virtualAccount: va
    });
  } catch (err: any) {
    const status = err?.name === "PartnerUnavailableError" ? 503 : 400;
    return res.status(status).json({ error: err?.message || "KYC verification failed" });
  }
});

export default router;
