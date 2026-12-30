import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { PrismaClient } from "@prisma/client";
import { paymentPartner } from "../adapters/paymentPartner";
import { requireAuth, AuthRequest } from "../middleware/auth";

const router = Router();
const prisma = new PrismaClient();
const JWT_SECRET = process.env.JWT_SECRET || "dev_efikpay_change_in_production";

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
    const exists = await prisma.user.findFirst({
      where: { OR: [{ email: data.email.toLowerCase() }, { phone: data.phone }] }
    });
    if (exists) {
      return res.status(409).json({ error: "Email or phone already registered" });
    }

    const passwordHash = await bcrypt.hash(data.password, 12);
    const pinHash = await bcrypt.hash(data.pin, 12);

    const vaDetails = await paymentPartner.provisionVirtualAccount({
      userId: "pending",
      firstName: data.firstName,
      lastName: data.lastName,
      email: data.email
    });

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
        wallet: {
          create: {
            balanceKobo: 2500000n, // Sandbox welcome balance: ₦25,000.00 (remove in prod)
            ledgerBalanceKobo: 2500000n,
            virtualAccounts: {
              create: {
                partnerName: vaDetails.partnerName,
                bankCode: vaDetails.bankCode,
                accountNumber: vaDetails.accountNumber,
                accountName: vaDetails.accountName,
                partnerRef: vaDetails.partnerRef
              }
            }
          }
        }
      },
      include: {
        wallet: { include: { virtualAccounts: true } }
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
    return res.status(400).json({ error: err.message || "Registration failed" });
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
  const { bvn, nin } = req.body;
  if (!bvn && !nin) {
    return res.status(400).json({ error: "Provide BVN or NIN for verification" });
  }
  if (bvn && !/^\d{11}$/.test(bvn)) {
    return res.status(400).json({ error: "BVN must be 11 digits" });
  }
  if (nin && !/^\d{11}$/.test(nin)) {
    return res.status(400).json({ error: "NIN must be 11 digits" });
  }

  // Hook: Call licensed KYC identity partner (e.g. NIBSS/NIMC verification via PSP)
  const newTier = bvn && nin ? "TIER_3" : "TIER_2";
  const newLimit = newTier === "TIER_3" ? 500000000n : 50000000n; // ₦5,000,000 or ₦500,000

  const user = await prisma.user.update({
    where: { id: req.user!.id },
    data: {
      bvnVerified: Boolean(bvn),
      ninVerified: Boolean(nin),
      kycTier: newTier,
      wallet: {
        update: { dailyLimitKobo: newLimit }
      }
    }
  });

  return res.json({
    kycTier: user.kycTier,
    bvnVerified: user.bvnVerified,
    ninVerified: user.ninVerified,
    dailyLimitKobo: newLimit.toString()
  });
});

export default router;
