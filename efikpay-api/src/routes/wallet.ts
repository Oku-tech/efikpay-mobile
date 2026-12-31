import { Router } from "express";
import { PrismaClient } from "@prisma/client";
import { z } from "zod";
import { requireAuth, requireTransactionPin, AuthRequest } from "../middleware/auth";
import { paymentPartner } from "../adapters/paymentPartner";
import { TIERS, Tier } from "../limits";
import {
  creditVirtualAccountInflow,
  executeBankTransfer,
  executeBillPayment,
  getSpentTodayKobo,
  provisionUserVirtualAccount,
  reconcilePendingTransaction
} from "../services/ledgerService";

const router = Router();
const prisma = new PrismaClient();

const virtualAccountSchema = z.object({
  middleName: z.string().max(60).optional(),
  bvn: z.string().regex(/^\d{11}$/, "BVN must be 11 digits").optional(),
  dob: z.string().regex(/^\d{2}\/\d{2}\/\d{4}$/, "DOB must be MM/DD/YYYY").optional(),
  gender: z.enum(["1", "2"]).optional(),
  address: z.string().min(5).max(200).optional()
});

const transferSchema = z.object({
  idempotencyKey: z.string().min(1).max(128),
  bankCode: z.string().min(1).max(20),
  bankName: z.string().min(1).max(100),
  accountNumber: z.string().regex(/^\d{10}$/),
  accountName: z.string().min(1).max(150),
  amountNaira: z.number().finite().positive().max(10000000),
  narration: z.string().max(140).optional()
});

const billLookupSchema = z.object({
  service: z.enum(["CABLE", "ELECTRICITY", "BETTING"]),
  provider: z.string().min(1).max(40),
  customerIdentifier: z.string().min(1).max(60),
  meterType: z.enum(["prepaid", "postpaid"]).optional()
});

const billSchema = z.object({
  idempotencyKey: z.string().min(1).max(128),
  category: z.enum(["AIRTIME", "DATA", "ELECTRICITY", "CABLE", "BETTING"]),
  provider: z.string().min(1).max(100),
  customerId: z.string().min(1).max(100),
  amountNaira: z.number().finite().positive().max(10000000),
  planCode: z.string().max(60).optional(),
  validationToken: z.string().max(200).optional(),
  productCode: z.string().max(100).optional(),
  customerName: z.string().max(150).optional()
});

function serializeTx(t: any) {
  return {
    ...t,
    amountKobo: t.amountKobo.toString(),
    feeKobo: t.feeKobo.toString()
  };
}

function handlePartnerError(res: any, err: any, fallbackStatus = 400) {
  const status = err?.name === "PartnerUnavailableError" ? 503 : fallbackStatus;
  return res.status(status).json({ error: err?.message || "Request failed" });
}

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

  const paymentRail = paymentPartner.getMode();
  const tier = user.kycTier as Tier;
  const spentTodayKobo = await getSpentTodayKobo(prisma, user.id);

  return res.json({
    paymentRail,
    user: {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      phone: user.phone,
      accountType: user.accountType,
      businessName: user.businessName,
      kycTier: user.kycTier,
      bvnVerified: user.bvnVerified,
      ninVerified: user.ninVerified
    },
    wallet: {
      currency: user.wallet.currency,
      balanceKobo: user.wallet.balanceKobo.toString(),
      ledgerBalanceKobo: user.wallet.ledgerBalanceKobo.toString(),
      heldBalanceKobo: user.wallet.heldBalanceKobo.toString(),
      dailyLimitKobo: TIERS[tier].dailyPayout.toString(),
      spentTodayKobo: spentTodayKobo.toString(),
      virtualAccounts: user.wallet.virtualAccounts.filter((va) => va.isActive)
    },
    transactions: user.transactions.map(serializeTx)
  });
});

router.post("/virtual-account", requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = virtualAccountSchema.parse(req.body || {});
    const virtualAccount = await provisionUserVirtualAccount({
      userId: req.user!.id,
      ...parsed
    });
    return res.status(201).json({ virtualAccount });
  } catch (err: any) {
    return handlePartnerError(res, err, 400);
  }
});

router.get("/banks", requireAuth, async (_req, res) => {
  try {
    const banks = await paymentPartner.getSupportedBanks();
    return res.json({ banks });
  } catch (err: any) {
    return handlePartnerError(res, err, 502);
  }
});

router.post("/name-enquiry", requireAuth, async (req, res) => {
  try {
    const { bankCode, accountNumber } = req.body;
    const result = await paymentPartner.resolveAccountName(bankCode, accountNumber);
    return res.json(result);
  } catch (err: any) {
    return handlePartnerError(res, err, 400);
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

    return res.json({ transaction: serializeTx(tx) });
  } catch (err: any) {
    return handlePartnerError(res, err, 400);
  }
});

router.get("/bills/catalog", requireAuth, (_req, res) => {
  return res.json({
    catalog: paymentPartner.getBillCatalog(),
    paymentRail: paymentPartner.getMode()
  });
});

router.get("/bills/data-bundles", requireAuth, async (req, res) => {
  try {
    const network = String(req.query.network || "").trim();
    if (!network) return res.status(400).json({ error: "network query param is required" });
    const bundles = await paymentPartner.getDataBundles(network);
    return res.json({ bundles });
  } catch (err: any) {
    return handlePartnerError(res, err, 400);
  }
});

router.get("/bills/products", requireAuth, async (req, res) => {
  try {
    const service = String(req.query.service || "").toUpperCase();
    const provider = String(req.query.provider || "").trim();
    if ((service !== "CABLE" && service !== "ELECTRICITY") || !provider) {
      return res.status(400).json({ error: "service (CABLE|ELECTRICITY) and provider are required" });
    }
    const products = await paymentPartner.getBillProducts(service, provider);
    return res.json({ products });
  } catch (err: any) {
    return handlePartnerError(res, err, 400);
  }
});

router.post("/bills/lookup", requireAuth, async (req, res) => {
  try {
    const parsed = billLookupSchema.parse(req.body);
    const result = await paymentPartner.lookupBillCustomer(parsed);
    return res.json(result);
  } catch (err: any) {
    return handlePartnerError(res, err, 400);
  }
});

router.post("/bills", requireAuth, requireTransactionPin, async (req: AuthRequest, res) => {
  try {
    const parsed = billSchema.parse(req.body);
    const amountKobo = BigInt(Math.round(parsed.amountNaira * 100));

    const tx = await executeBillPayment({
      userId: req.user!.id,
      idempotencyKey: parsed.idempotencyKey,
      category: parsed.category,
      provider: parsed.provider,
      customerId: parsed.customerId,
      amountKobo,
      planCode: parsed.planCode,
      validationToken: parsed.validationToken,
      productCode: parsed.productCode,
      customerName: parsed.customerName
    });

    return res.json({ transaction: serializeTx(tx) });
  } catch (err: any) {
    return handlePartnerError(res, err, 400);
  }
});

router.get("/transactions", requireAuth, async (req: AuthRequest, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit || 50), 1), 100);
  const transactions = await prisma.transaction.findMany({
    where: { userId: req.user!.id },
    orderBy: { createdAt: "desc" },
    take: limit
  });
  return res.json({ transactions: transactions.map(serializeTx) });
});

router.post("/transactions/:id/requery", requireAuth, async (req: AuthRequest, res) => {
  try {
    const tx = await reconcilePendingTransaction(req.user!.id, req.params.id);
    return res.json({ transaction: serializeTx(tx) });
  } catch (err: any) {
    return handlePartnerError(res, err, 400);
  }
});

// Sandbox helper to simulate an incoming bank transfer ONLY in local sandbox mode
router.post("/sandbox/simulate-inflow", requireAuth, async (req: AuthRequest, res) => {
  if (paymentPartner.getMode() !== "sandbox") {
    return res.status(403).json({ error: "Simulated inflows are disabled outside local sandbox mode" });
  }
  const wallet = await prisma.wallet.findUnique({
    where: { userId: req.user!.id },
    include: { virtualAccounts: true }
  });
  const va = wallet?.virtualAccounts[0];
  if (!va) return res.status(404).json({ error: "No virtual account found. Activate your account first." });

  const amountKobo = BigInt(Math.round(Number(req.body.amountNaira || 10000) * 100));
  const tx = await creditVirtualAccountInflow({
    accountNumber: va.accountNumber,
    amountKobo,
    partnerRef: `SIM-${Date.now()}`,
    senderName: "SANDBOX SENDER",
    senderBank: "Partner Demo Bank",
    narration: "Simulated Virtual Account Inflow"
  });

  return res.json({ transaction: serializeTx(tx) });
});

export default router;
