import { Router } from "express";
import { PrismaClient } from "@prisma/client";
import { requireAuth, requireTransactionPin, AuthRequest } from "../middleware/auth";
import { paymentPartner } from "../adapters/paymentPartner";
import { executeBankTransfer, executeBillPayment, creditVirtualAccountInflow } from "../services/ledgerService";
import { z } from "zod";

const router = Router();
const prisma = new PrismaClient();
const transferSchema = z.object({
  idempotencyKey: z.string().min(1).max(128),
  bankCode: z.string().min(1).max(20),
  bankName: z.string().min(1).max(100),
  accountNumber: z.string().regex(/^\d{10}$/),
  accountName: z.string().min(1).max(150),
  amountNaira: z.number().finite().positive().max(10000000),
  narration: z.string().max(140).optional()
});
const billSchema = z.object({
  idempotencyKey: z.string().min(1).max(128),
  category: z.enum(["AIRTIME", "DATA", "ELECTRICITY", "CABLE"]),
  provider: z.string().min(1).max(100),
  customerId: z.string().min(1).max(100),
  amountNaira: z.number().finite().positive().max(10000000)
});

router.get("/dashboard", requireAuth, async (req: AuthRequest, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.id },
    include: {
      wallet: { include: { virtualAccounts: true } },
      transactions: { orderBy: { createdAt: "desc" }, take: 15 }
    }
  });

  if (!user || !user.wallet) {
    return res.status(404).json({ error: "Wallet not found" });
  }

  return res.json({
    user: {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      accountType: user.accountType,
      businessName: user.businessName,
      kycTier: process.env.NODE_ENV === "production" ? "TIER_1" : user.kycTier,
      bvnVerified: process.env.NODE_ENV === "production" ? false : user.bvnVerified,
      ninVerified: process.env.NODE_ENV === "production" ? false : user.ninVerified
    },
    wallet: {
      currency: user.wallet.currency,
      balanceKobo: process.env.NODE_ENV === "production" ? "0" : user.wallet.balanceKobo.toString(),
      dailyLimitKobo: user.wallet.dailyLimitKobo.toString(),
      virtualAccounts: process.env.NODE_ENV === "production" ? [] : user.wallet.virtualAccounts
    },
    transactions: (process.env.NODE_ENV === "production" ? [] : user.transactions).map((t) => ({
      ...t,
      amountKobo: t.amountKobo.toString(),
      feeKobo: t.feeKobo.toString()
    }))
  });
});

router.get("/banks", requireAuth, async (_req, res) => {
  try {
    const banks = await paymentPartner.getSupportedBanks();
    return res.json({ banks });
  } catch (err: any) {
    const status = err.name === "PartnerUnavailableError" ? 503 : 502;
    return res.status(status).json({ error: err.message || "Bank list unavailable" });
  }
});

router.post("/name-enquiry", requireAuth, async (req, res) => {
  try {
    const { bankCode, accountNumber } = req.body;
    const result = await paymentPartner.resolveAccountName(bankCode, accountNumber);
    return res.json(result);
  } catch (err: any) {
    const status = err.name === "PartnerUnavailableError" ? 503 : 400;
    return res.status(status).json({ error: err.message });
  }
});

router.post("/transfer", requireAuth, requireTransactionPin, async (req: AuthRequest, res) => {
  try {
    const { idempotencyKey, bankCode, bankName, accountNumber, accountName, amountNaira, narration } =
      transferSchema.parse(req.body);

    const amountKobo = BigInt(Math.round(amountNaira * 100));
    const tx = await executeBankTransfer({
      userId: req.user!.id,
      idempotencyKey,
      bankCode,
      bankName,
      accountNumber,
      accountName,
      amountKobo,
      narration: narration || ""
    });

    return res.json({
      transaction: {
        ...tx,
        amountKobo: tx.amountKobo.toString(),
        feeKobo: tx.feeKobo.toString()
      }
    });
  } catch (err: any) {
    const status = err.name === "PartnerUnavailableError" ? 503 : 400;
    return res.status(status).json({ error: err.message });
  }
});

router.post("/bills", requireAuth, requireTransactionPin, async (req: AuthRequest, res) => {
  try {
    const { idempotencyKey, category, provider, customerId, amountNaira } = billSchema.parse(req.body);
    const amountKobo = BigInt(Math.round(amountNaira * 100));

    const tx = await executeBillPayment({
      userId: req.user!.id,
      idempotencyKey,
      category,
      provider,
      customerId,
      amountKobo
    });

    return res.json({
      transaction: {
        ...tx,
        amountKobo: tx.amountKobo.toString(),
        feeKobo: tx.feeKobo.toString()
      }
    });
  } catch (err: any) {
    const status = err.name === "PartnerUnavailableError" ? 503 : 400;
    return res.status(status).json({ error: err.message });
  }
});

// Sandbox helper to simulate an incoming bank transfer to user's virtual account
router.post("/sandbox/simulate-inflow", requireAuth, async (req: AuthRequest, res) => {
  if (process.env.NODE_ENV === "production") {
    return res.status(403).json({ error: "Disabled in production" });
  }
  const wallet = await prisma.wallet.findUnique({
    where: { userId: req.user!.id },
    include: { virtualAccounts: true }
  });
  const va = wallet?.virtualAccounts[0];
  if (!va) return res.status(404).json({ error: "No virtual account found" });

  const amountKobo = BigInt(Math.round(Number(req.body.amountNaira || 10000) * 100));
  const tx = await creditVirtualAccountInflow({
    accountNumber: va.accountNumber,
    amountKobo,
    partnerRef: `SIM-${Date.now()}`,
    senderName: "SANDBOX SENDER",
    senderBank: "Partner Demo Bank",
    narration: "Simulated Virtual Account Inflow"
  });

  return res.json({
    transaction: { ...tx, amountKobo: tx.amountKobo.toString(), feeKobo: tx.feeKobo.toString() }
  });
});

export default router;
