import { Router } from "express";
import { PrismaClient } from "@prisma/client";
import { requireAuth, requireTransactionPin, AuthRequest } from "../middleware/auth";
import { paymentPartner } from "../adapters/paymentPartner";
import { executeBankTransfer, executeBillPayment, creditVirtualAccountInflow } from "../services/ledgerService";

const router = Router();
const prisma = new PrismaClient();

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
      kycTier: user.kycTier,
      bvnVerified: user.bvnVerified,
      ninVerified: user.ninVerified
    },
    wallet: {
      currency: user.wallet.currency,
      balanceKobo: user.wallet.balanceKobo.toString(),
      dailyLimitKobo: user.wallet.dailyLimitKobo.toString(),
      virtualAccounts: user.wallet.virtualAccounts
    },
    transactions: user.transactions.map((t) => ({
      ...t,
      amountKobo: t.amountKobo.toString(),
      feeKobo: t.feeKobo.toString()
    }))
  });
});

router.get("/banks", requireAuth, async (_req, res) => {
  const banks = await paymentPartner.getSupportedBanks();
  return res.json({ banks });
});

router.post("/name-enquiry", requireAuth, async (req, res) => {
  try {
    const { bankCode, accountNumber } = req.body;
    const result = await paymentPartner.resolveAccountName(bankCode, accountNumber);
    return res.json(result);
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

router.post("/transfer", requireAuth, requireTransactionPin, async (req: AuthRequest, res) => {
  try {
    const { idempotencyKey, bankCode, bankName, accountNumber, accountName, amountNaira, narration } = req.body;
    if (!idempotencyKey) {
      return res.status(400).json({ error: "idempotencyKey is required" });
    }

    const amountKobo = BigInt(Math.round(Number(amountNaira) * 100));
    const tx = await executeBankTransfer({
      userId: req.user!.id,
      idempotencyKey,
      bankCode,
      bankName,
      accountNumber,
      accountName,
      amountKobo,
      narration
    });

    return res.json({
      transaction: {
        ...tx,
        amountKobo: tx.amountKobo.toString(),
        feeKobo: tx.feeKobo.toString()
      }
    });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

router.post("/bills", requireAuth, requireTransactionPin, async (req: AuthRequest, res) => {
  try {
    const { idempotencyKey, category, provider, customerId, amountNaira } = req.body;
    const amountKobo = BigInt(Math.round(Number(amountNaira) * 100));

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
    return res.status(400).json({ error: err.message });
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
