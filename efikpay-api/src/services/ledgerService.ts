import crypto from "crypto";
import { Prisma, PrismaClient, TxStatus, TxType } from "@prisma/client";
import { BillCategory, assertPaymentPartnerAvailable, paymentPartner } from "../adapters/paymentPartner";
import { TIERS, Tier, canPayOut, canReceive } from "../limits";

const prisma = new PrismaClient();

export const TRANSFER_FEE_KOBO = 1000n; // ₦10.00 flat platform/partner fee

function generateReference(prefix: string): string {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
}

function startOfTodayLagos(): Date {
  // Nigeria (WAT) is fixed UTC+1 with no DST
  const now = new Date();
  const lagosNow = new Date(now.getTime() + 60 * 60 * 1000);
  const startLagosUtc = Date.UTC(
    lagosNow.getUTCFullYear(),
    lagosNow.getUTCMonth(),
    lagosNow.getUTCDate()
  );
  return new Date(startLagosUtc - 60 * 60 * 1000);
}

export async function getSpentTodayKobo(
  db: Prisma.TransactionClient | PrismaClient,
  userId: string
): Promise<bigint> {
  const agg = await db.transaction.aggregate({
    where: {
      userId,
      type: { in: [TxType.DEBIT_TRANSFER, TxType.DEBIT_BILLS, TxType.DEBIT_BETTING] },
      status: { in: [TxStatus.PENDING, TxStatus.SUCCESS] },
      createdAt: { gte: startOfTodayLagos() }
    },
    _sum: {
      amountKobo: true,
      feeKobo: true
    }
  });
  return (agg._sum.amountKobo ?? 0n) + (agg._sum.feeKobo ?? 0n);
}

function mergeMetadata(
  existing: Prisma.JsonValue | null,
  extra?: Record<string, unknown>
): Prisma.InputJsonValue | undefined {
  if (!extra) return undefined;
  const base =
    existing && typeof existing === "object" && !Array.isArray(existing)
      ? (existing as Record<string, unknown>)
      : {};
  return { ...base, ...extra } as Prisma.InputJsonValue;
}

async function reverseTransactionDebit(params: {
  transactionId: string;
  walletId: string;
  refundKobo: bigint;
  partnerRef?: string;
  reason?: string;
}) {
  return prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<Array<{ status: TxStatus; metadata: Prisma.JsonValue | null }>>`
      SELECT status, metadata FROM "Transaction" WHERE id = ${params.transactionId} FOR UPDATE
    `;
    const current = locked[0];
    if (!current || current.status !== TxStatus.PENDING) {
      return tx.transaction.findUniqueOrThrow({ where: { id: params.transactionId } });
    }

    const wallets = await tx.$queryRaw<Array<{ id: string; balanceKobo: bigint; ledgerBalanceKobo: bigint }>>`
      SELECT id, "balanceKobo", "ledgerBalanceKobo"
      FROM "Wallet"
      WHERE id = ${params.walletId}
      FOR UPDATE
    `;
    const wallet = wallets[0];
    if (!wallet) throw new Error("Wallet not found during reversal");

    const refundedBalance = wallet.balanceKobo + params.refundKobo;
    const refundedLedger = wallet.ledgerBalanceKobo + params.refundKobo;

    await tx.wallet.update({
      where: { id: wallet.id },
      data: {
        balanceKobo: refundedBalance,
        ledgerBalanceKobo: refundedLedger
      }
    });

    await tx.ledgerEntry.create({
      data: {
        transactionId: params.transactionId,
        walletId: wallet.id,
        direction: "CREDIT",
        amountKobo: params.refundKobo,
        balanceAfterKobo: refundedBalance
      }
    });

    return tx.transaction.update({
      where: { id: params.transactionId },
      data: {
        status: TxStatus.REVERSED,
        ...(params.partnerRef ? { partnerRef: params.partnerRef } : {}),
        metadata: mergeMetadata(current.metadata, {
          reversalReason: params.reason || "Payment rail rejected transaction",
          reversedAt: new Date().toISOString()
        })
      }
    });
  });
}

export async function executeBankTransfer(params: {
  userId: string;
  idempotencyKey: string;
  bankCode: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  amountKobo: bigint;
  narration: string;
}) {
  assertPaymentPartnerAvailable();
  if (params.amountKobo < 10000n) {
    throw new Error("Minimum transfer amount is ₦100.00");
  }

  const narration = params.narration || `Transfer to ${params.accountName}`;

  const existing = await prisma.transaction.findUnique({
    where: { userId_idempotencyKey: { userId: params.userId, idempotencyKey: params.idempotencyKey } }
  });
  if (existing) {
    if (
      existing.type === TxType.DEBIT_TRANSFER &&
      existing.amountKobo === params.amountKobo &&
      existing.counterpartyName === params.accountName &&
      existing.counterpartyBank === params.bankName &&
      existing.counterpartyAcct === params.accountNumber &&
      existing.narration === narration
    ) {
      return existing;
    }
    throw new Error("Idempotency key was already used with different transaction details");
  }

  const feeKobo = TRANSFER_FEE_KOBO;
  const totalDebitKobo = params.amountKobo + feeKobo;
  const reference = generateReference("EFK-TRF");

  // Phase 1: Lock wallet row, enforce balance + daily KYC tier limit, and reserve funds atomically
  const pendingTx = await prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { id: params.userId } });
    if (!user || !user.isActive) throw new Error("Account is unavailable");

    const wallets = await tx.$queryRaw<
      Array<{ id: string; balanceKobo: bigint; ledgerBalanceKobo: bigint; dailyLimitKobo: bigint }>
    >`
      SELECT id, "balanceKobo", "ledgerBalanceKobo", "dailyLimitKobo"
      FROM "Wallet"
      WHERE "userId" = ${params.userId}
      FOR UPDATE
    `;

    const wallet = wallets[0];
    if (!wallet) throw new Error("Wallet not found");
    if (wallet.balanceKobo < totalDebitKobo) throw new Error("Insufficient wallet balance");

    const spentToday = await getSpentTodayKobo(tx, params.userId);
    const tier = user.kycTier as Tier;
    if (!canPayOut(tier, wallet.balanceKobo, spentToday, totalDebitKobo)) {
      const dailyMaxNaira = Number(TIERS[tier].dailyPayout) / 100;
      throw new Error(
        `This transfer exceeds your ${tier.replace("_", " ")} daily limit (₦${dailyMaxNaira.toLocaleString()}). Upgrade KYC to increase limits.`
      );
    }

    const newBalance = wallet.balanceKobo - totalDebitKobo;
    const newLedger = wallet.ledgerBalanceKobo - totalDebitKobo;

    await tx.wallet.update({
      where: { id: wallet.id },
      data: {
        balanceKobo: newBalance,
        ledgerBalanceKobo: newLedger
      }
    });

    const transaction = await tx.transaction.create({
      data: {
        reference,
        idempotencyKey: params.idempotencyKey,
        userId: params.userId,
        type: TxType.DEBIT_TRANSFER,
        status: TxStatus.PENDING,
        amountKobo: params.amountKobo,
        feeKobo,
        narration,
        counterpartyName: params.accountName,
        counterpartyBank: params.bankName,
        counterpartyAcct: params.accountNumber,
        metadata: {
          bankCode: params.bankCode
        }
      }
    });

    await tx.ledgerEntry.create({
      data: {
        transactionId: transaction.id,
        walletId: wallet.id,
        direction: "DEBIT",
        amountKobo: totalDebitKobo,
        balanceAfterKobo: newBalance
      }
    });

    return { transaction, walletId: wallet.id };
  });

  // Phase 2: Call Squad Transfer API outside DB lock
  try {
    const partnerRes = await paymentPartner.initiateBankTransfer({
      reference,
      bankCode: params.bankCode,
      accountNumber: params.accountNumber,
      accountName: params.accountName,
      amountKobo: params.amountKobo,
      narration
    });

    if (partnerRes.status === "FAILED") {
      return await reverseTransactionDebit({
        transactionId: pendingTx.transaction.id,
        walletId: pendingTx.walletId,
        refundKobo: totalDebitKobo,
        partnerRef: partnerRes.partnerRef,
        reason: partnerRes.message
      });
    }

    return await prisma.transaction.update({
      where: { id: pendingTx.transaction.id },
      data: {
        status: partnerRes.status === "SUCCESS" ? TxStatus.SUCCESS : TxStatus.PENDING,
        partnerRef: partnerRes.partnerRef,
        metadata: mergeMetadata(pendingTx.transaction.metadata, {
          ...(partnerRes.metadata || {}),
          providerMessage: partnerRes.message || null
        })
      }
    });
  } catch (err: any) {
    // Keep PENDING if outcome is uncertain after hitting external rail
    return await prisma.transaction.update({
      where: { id: pendingTx.transaction.id },
      data: {
        metadata: mergeMetadata(pendingTx.transaction.metadata, {
          providerMessage: err?.message || "Transfer pending confirmation"
        })
      }
    });
  }
}

export async function executeBillPayment(params: {
  userId: string;
  idempotencyKey: string;
  category: BillCategory;
  provider: string;
  customerId: string;
  amountKobo: bigint;
  planCode?: string;
  validationToken?: string;
  productCode?: string;
  customerName?: string;
}) {
  assertPaymentPartnerAvailable();
  if (params.amountKobo < 5000n) {
    throw new Error("Minimum bill amount is ₦50.00");
  }

  const txType = params.category === "BETTING" ? TxType.DEBIT_BETTING : TxType.DEBIT_BILLS;
  const narration = `${params.provider} ${params.category} (${params.customerId})`;

  const existing = await prisma.transaction.findUnique({
    where: { userId_idempotencyKey: { userId: params.userId, idempotencyKey: params.idempotencyKey } }
  });
  if (existing) {
    if (
      existing.type === txType &&
      existing.amountKobo === params.amountKobo &&
      existing.counterpartyName === params.provider &&
      existing.counterpartyAcct === params.customerId &&
      existing.narration === narration
    ) {
      return existing;
    }
    throw new Error("Idempotency key was already used with different transaction details");
  }

  const reference = generateReference(params.category === "BETTING" ? "EFK-BET" : "EFK-BIL");

  const pendingTx = await prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { id: params.userId } });
    if (!user || !user.isActive) throw new Error("Account is unavailable");

    const wallets = await tx.$queryRaw<Array<{ id: string; balanceKobo: bigint; ledgerBalanceKobo: bigint }>>`
      SELECT id, "balanceKobo", "ledgerBalanceKobo"
      FROM "Wallet"
      WHERE "userId" = ${params.userId}
      FOR UPDATE
    `;
    const wallet = wallets[0];
    if (!wallet) throw new Error("Wallet not found");
    if (wallet.balanceKobo < params.amountKobo) throw new Error("Insufficient wallet balance");

    const spentToday = await getSpentTodayKobo(tx, params.userId);
    const tier = user.kycTier as Tier;
    if (!canPayOut(tier, wallet.balanceKobo, spentToday, params.amountKobo)) {
      const dailyMaxNaira = Number(TIERS[tier].dailyPayout) / 100;
      throw new Error(
        `This payment exceeds your ${tier.replace("_", " ")} daily limit (₦${dailyMaxNaira.toLocaleString()}). Upgrade KYC to increase limits.`
      );
    }

    const newBalance = wallet.balanceKobo - params.amountKobo;
    const newLedger = wallet.ledgerBalanceKobo - params.amountKobo;

    await tx.wallet.update({
      where: { id: wallet.id },
      data: { balanceKobo: newBalance, ledgerBalanceKobo: newLedger }
    });

    const transaction = await tx.transaction.create({
      data: {
        reference,
        idempotencyKey: params.idempotencyKey,
        userId: params.userId,
        type: txType,
        status: TxStatus.PENDING,
        amountKobo: params.amountKobo,
        feeKobo: 0n,
        narration,
        counterpartyName: params.customerName || params.provider,
        counterpartyBank: params.provider,
        counterpartyAcct: params.customerId,
        metadata: {
          service: params.category,
          provider: params.provider,
          planCode: params.planCode || null,
          productCode: params.productCode || null
        }
      }
    });

    await tx.ledgerEntry.create({
      data: {
        transactionId: transaction.id,
        walletId: wallet.id,
        direction: "DEBIT",
        amountKobo: params.amountKobo,
        balanceAfterKobo: newBalance
      }
    });

    return { transaction, walletId: wallet.id, userEmail: user.email, userPhone: user.phone };
  });

  try {
    const partnerRes = await paymentPartner.payBill({
      reference,
      category: params.category,
      provider: params.provider,
      customerId: params.customerId,
      amountKobo: params.amountKobo,
      planCode: params.planCode,
      validationToken: params.validationToken,
      productCode: params.productCode,
      customerPhone: pendingTx.userPhone,
      customerEmail: pendingTx.userEmail
    });

    if (partnerRes.status === "FAILED") {
      return await reverseTransactionDebit({
        transactionId: pendingTx.transaction.id,
        walletId: pendingTx.walletId,
        refundKobo: params.amountKobo,
        partnerRef: partnerRes.partnerRef,
        reason: partnerRes.message
      });
    }

    return await prisma.transaction.update({
      where: { id: pendingTx.transaction.id },
      data: {
        status: partnerRes.status === "SUCCESS" ? TxStatus.SUCCESS : TxStatus.PENDING,
        partnerRef: partnerRes.partnerRef,
        metadata: mergeMetadata(pendingTx.transaction.metadata, {
          ...(partnerRes.metadata || {}),
          merchantReference: partnerRes.merchantReference || partnerRes.partnerRef,
          token: partnerRes.token || null,
          totalUnits: partnerRes.totalUnits || null,
          receiptNumber: partnerRes.receiptNumber || null,
          providerMessage: partnerRes.message || null
        })
      }
    });
  } catch (err: any) {
    // Only validation errors thrown before reaching provider should reverse immediately
    return await reverseTransactionDebit({
      transactionId: pendingTx.transaction.id,
      walletId: pendingTx.walletId,
      refundKobo: params.amountKobo,
      reason: err?.message || "Bill payment failed before submission"
    });
  }
}

export async function creditVirtualAccountInflow(params: {
  accountNumber?: string;
  customerIdentifier?: string;
  amountKobo: bigint;
  partnerRef: string;
  senderName: string;
  senderBank: string;
  narration: string;
  frozenRef?: string | null;
  freezeReason?: string | null;
}) {
  assertPaymentPartnerAvailable();
  if (params.amountKobo <= 0n) {
    throw new Error("Inflow amount must be greater than zero");
  }

  const existing = await prisma.transaction.findFirst({
    where: { partnerRef: params.partnerRef }
  });
  if (existing) return existing;

  return prisma.$transaction(async (tx) => {
    const va = await tx.virtualAccount.findFirst({
      where: {
        OR: [
          ...(params.accountNumber ? [{ accountNumber: params.accountNumber }] : []),
          ...(params.customerIdentifier ? [{ partnerRef: params.customerIdentifier }] : [])
        ]
      },
      include: { wallet: { include: { user: true } } }
    });
    if (!va) throw new Error("Unknown virtual account");

    const wallets = await tx.$queryRaw<
      Array<{ id: string; balanceKobo: bigint; ledgerBalanceKobo: bigint; heldBalanceKobo: bigint }>
    >`
      SELECT id, "balanceKobo", "ledgerBalanceKobo", "heldBalanceKobo"
      FROM "Wallet"
      WHERE id = ${va.walletId}
      FOR UPDATE
    `;
    const wallet = wallets[0];
    const tier = va.wallet.user.kycTier as Tier;

    const isFrozenByPartner = Boolean(params.frozenRef);
    const withinTierLimits = canReceive(tier, wallet.balanceKobo, params.amountKobo);
    const shouldHold = isFrozenByPartner || !withinTierLimits;

    const holdReason = isFrozenByPartner
      ? params.freezeReason || `Held by bank partner (${params.frozenRef})`
      : !withinTierLimits
      ? `Deposit exceeds ${tier.replace("_", " ")} account limit and is held pending KYC upgrade/review`
      : null;

    if (shouldHold) {
      const newHeld = wallet.heldBalanceKobo + params.amountKobo;
      const newLedger = wallet.ledgerBalanceKobo + params.amountKobo;

      await tx.wallet.update({
        where: { id: wallet.id },
        data: { heldBalanceKobo: newHeld, ledgerBalanceKobo: newLedger }
      });

      const transaction = await tx.transaction.create({
        data: {
          reference: generateReference("EFK-HOLD"),
          userId: va.wallet.userId,
          type: TxType.CREDIT_INFLOW,
          status: TxStatus.HELD,
          amountKobo: params.amountKobo,
          feeKobo: 0n,
          narration: params.narration || `Held inflow from ${params.senderName}`,
          counterpartyName: params.senderName,
          counterpartyBank: params.senderBank,
          counterpartyAcct: va.accountNumber,
          partnerRef: params.partnerRef,
          metadata: {
            holdReason,
            freezeTransactionRef: params.frozenRef || null
          }
        }
      });

      await tx.ledgerEntry.create({
        data: {
          transactionId: transaction.id,
          walletId: wallet.id,
          direction: "CREDIT",
          amountKobo: params.amountKobo,
          balanceAfterKobo: wallet.balanceKobo
        }
      });

      return transaction;
    }

    const newBalance = wallet.balanceKobo + params.amountKobo;
    const newLedger = wallet.ledgerBalanceKobo + params.amountKobo;

    await tx.wallet.update({
      where: { id: wallet.id },
      data: { balanceKobo: newBalance, ledgerBalanceKobo: newLedger }
    });

    const transaction = await tx.transaction.create({
      data: {
        reference: generateReference("EFK-IN"),
        userId: va.wallet.userId,
        type: TxType.CREDIT_INFLOW,
        status: TxStatus.SUCCESS,
        amountKobo: params.amountKobo,
        feeKobo: 0n,
        narration: params.narration || `Inflow from ${params.senderName}`,
        counterpartyName: params.senderName,
        counterpartyBank: params.senderBank,
        counterpartyAcct: va.accountNumber,
        partnerRef: params.partnerRef
      }
    });

    await tx.ledgerEntry.create({
      data: {
        transactionId: transaction.id,
        walletId: wallet.id,
        direction: "CREDIT",
        amountKobo: params.amountKobo,
        balanceAfterKobo: newBalance
      }
    });

    return transaction;
  });
}

export async function reconcilePendingTransaction(userId: string, transactionId: string) {
  assertPaymentPartnerAvailable();
  const txRecord = await prisma.transaction.findFirst({
    where: { id: transactionId, userId }
  });
  if (!txRecord) throw new Error("Transaction not found");
  if (txRecord.status !== TxStatus.PENDING) return txRecord;

  const wallet = await prisma.wallet.findUnique({ where: { userId } });
  if (!wallet) throw new Error("Wallet not found");

  const ref = txRecord.partnerRef || txRecord.reference;

  if (txRecord.type === TxType.DEBIT_TRANSFER) {
    const res = await paymentPartner.requeryBankTransfer(ref);
    if (res.status === "SUCCESS") {
      return prisma.transaction.update({
        where: { id: txRecord.id },
        data: {
          status: TxStatus.SUCCESS,
          metadata: mergeMetadata(txRecord.metadata, {
            ...(res.metadata || {}),
            providerMessage: res.message || null,
            confirmedAt: new Date().toISOString()
          })
        }
      });
    }
    if (res.status === "FAILED") {
      return reverseTransactionDebit({
        transactionId: txRecord.id,
        walletId: wallet.id,
        refundKobo: txRecord.amountKobo + txRecord.feeKobo,
        partnerRef: res.partnerRef,
        reason: res.message
      });
    }
    return txRecord;
  }

  if (txRecord.type === TxType.DEBIT_BILLS || txRecord.type === TxType.DEBIT_BETTING) {
    const metaObj =
      txRecord.metadata && typeof txRecord.metadata === "object" && !Array.isArray(txRecord.metadata)
        ? (txRecord.metadata as Record<string, unknown>)
        : {};
    const service = String(metaObj.service || "").toUpperCase();
    const isAirtimeOrData = service === "AIRTIME" || service === "DATA";
    const merchantRef = String(metaObj.merchantReference || ref);
    const res = await paymentPartner.checkBillStatus(merchantRef, isAirtimeOrData);

    if (res.status === "SUCCESS") {
      return prisma.transaction.update({
        where: { id: txRecord.id },
        data: {
          status: TxStatus.SUCCESS,
          metadata: mergeMetadata(txRecord.metadata, {
            ...(res.metadata || {}),
            token: res.token || metaObj.token || null,
            totalUnits: res.totalUnits || metaObj.totalUnits || null,
            receiptNumber: res.receiptNumber || metaObj.receiptNumber || null,
            providerMessage: res.message || null,
            confirmedAt: new Date().toISOString()
          })
        }
      });
    }
    if (res.status === "FAILED") {
      return reverseTransactionDebit({
        transactionId: txRecord.id,
        walletId: wallet.id,
        refundKobo: txRecord.amountKobo + txRecord.feeKobo,
        partnerRef: res.partnerRef,
        reason: res.message
      });
    }
    return txRecord;
  }

  return txRecord;
}

export async function provisionUserVirtualAccount(params: {
  userId: string;
  middleName?: string;
  bvn?: string;
  dob?: string; // mm/dd/yyyy
  gender?: "1" | "2";
  address?: string;
}) {
  assertPaymentPartnerAvailable();

  const user = await prisma.user.findUnique({
    where: { id: params.userId },
    include: { wallet: { include: { virtualAccounts: true } } }
  });
  if (!user || !user.wallet) throw new Error("Account or wallet not found");

  const existingActive = user.wallet.virtualAccounts.find((va) => va.isActive);
  if (existingActive) {
    return existingActive;
  }

  const provisioned = await paymentPartner.provisionVirtualAccount({
    userId: user.id,
    firstName: user.firstName,
    middleName: params.middleName,
    lastName: user.lastName,
    email: user.email,
    phone: user.phone,
    bvn: params.bvn,
    dob: params.dob,
    gender: params.gender,
    address: params.address,
    accountType: user.accountType,
    businessName: user.businessName || undefined
  });

  return prisma.$transaction(async (tx) => {
    const va = await tx.virtualAccount.create({
      data: {
        walletId: user.wallet!.id,
        partnerName: provisioned.partnerName,
        bankCode: provisioned.bankCode,
        accountNumber: provisioned.accountNumber,
        accountName: provisioned.accountName,
        partnerRef: provisioned.partnerRef
      }
    });

    if (params.bvn) {
      const nextTier = user.kycTier === "TIER_1" ? "TIER_2" : user.kycTier;
      await tx.user.update({
        where: { id: user.id },
        data: {
          bvnVerified: true,
          kycTier: nextTier
        }
      });
      await tx.wallet.update({
        where: { id: user.wallet!.id },
        data: {
          dailyLimitKobo: TIERS[nextTier as Tier].dailyPayout
        }
      });
    }

    return va;
  });
}
