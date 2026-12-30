import crypto from "crypto";
import { PrismaClient, TxType } from "@prisma/client";
import { assertPaymentPartnerAvailable, paymentPartner } from "../adapters/paymentPartner";

const prisma = new PrismaClient();

export const TRANSFER_FEE_KOBO = 1000n; // ₦10.00 flat platform/partner fee

function generateReference(prefix: string): string {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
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

  // Idempotency check
  const existing = await prisma.transaction.findUnique({
    where: { userId_idempotencyKey: { userId: params.userId, idempotencyKey: params.idempotencyKey } }
  });
  if (existing) {
    const narration = params.narration || `Transfer to ${params.accountName}`;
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

  // Phase 1: Lock wallet row & reserve funds atomically
  const pendingTx = await prisma.$transaction(async (tx) => {
    const wallets = await tx.$queryRaw<Array<{ id: string; balanceKobo: bigint; dailyLimitKobo: bigint }>>`
      SELECT id, "balanceKobo", "dailyLimitKobo"
      FROM "Wallet"
      WHERE "userId" = ${params.userId}
      FOR UPDATE
    `;

    const wallet = wallets[0];
    if (!wallet) throw new Error("Wallet not found");
    if (wallet.balanceKobo < totalDebitKobo) throw new Error("Insufficient wallet balance");
    if (params.amountKobo > wallet.dailyLimitKobo) {
      throw new Error("Transfer exceeds your current KYC tier limit. Upgrade KYC to increase limits.");
    }

    const newBalance = wallet.balanceKobo - totalDebitKobo;

    await tx.wallet.update({
      where: { id: wallet.id },
      data: {
        balanceKobo: newBalance,
        ledgerBalanceKobo: newBalance
      }
    });

    const transaction = await tx.transaction.create({
      data: {
        reference,
        idempotencyKey: params.idempotencyKey,
        userId: params.userId,
        type: TxType.DEBIT_TRANSFER,
        status: "PENDING",
        amountKobo: params.amountKobo,
        feeKobo,
        narration: params.narration || `Transfer to ${params.accountName}`,
        counterpartyName: params.accountName,
        counterpartyBank: params.bankName,
        counterpartyAcct: params.accountNumber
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

  // Phase 2: Call Licensed Partner Bank / Processor outside DB lock
  try {
    const partnerRes = await paymentPartner.initiateBankTransfer({
      reference,
      bankCode: params.bankCode,
      accountNumber: params.accountNumber,
      accountName: params.accountName,
      amountKobo: params.amountKobo,
      narration: params.narration
    });

    return await prisma.transaction.update({
      where: { id: pendingTx.transaction.id },
      data: {
        status: partnerRes.status,
        partnerRef: partnerRes.partnerRef
      }
    });
  } catch (err) {
    // Phase 3: Automatic reversal if partner rail rejects immediately
    return await prisma.$transaction(async (tx) => {
      const wallet = await tx.wallet.findUniqueOrThrow({ where: { id: pendingTx.walletId } });
      const refundedBalance = wallet.balanceKobo + totalDebitKobo;

      await tx.wallet.update({
        where: { id: wallet.id },
        data: {
          balanceKobo: refundedBalance,
          ledgerBalanceKobo: refundedBalance
        }
      });

      await tx.ledgerEntry.create({
        data: {
          transactionId: pendingTx.transaction.id,
          walletId: wallet.id,
          direction: "CREDIT",
          amountKobo: totalDebitKobo,
          balanceAfterKobo: refundedBalance
        }
      });

      return tx.transaction.update({
        where: { id: pendingTx.transaction.id },
        data: { status: "REVERSED" }
      });
    });
  }
}

export async function executeBillPayment(params: {
  userId: string;
  idempotencyKey: string;
  category: "AIRTIME" | "DATA" | "ELECTRICITY" | "CABLE";
  provider: string;
  customerId: string;
  amountKobo: bigint;
}) {
  assertPaymentPartnerAvailable();
  if (params.amountKobo < 5000n) {
    throw new Error("Minimum bill amount is ₦50.00");
  }

  const existing = await prisma.transaction.findUnique({
    where: { userId_idempotencyKey: { userId: params.userId, idempotencyKey: params.idempotencyKey } }
  });
  if (existing) {
    if (
      existing.type === TxType.DEBIT_BILLS &&
      existing.amountKobo === params.amountKobo &&
      existing.counterpartyName === params.provider &&
      existing.counterpartyAcct === params.customerId &&
      existing.narration === `${params.provider} ${params.category} (${params.customerId})`
    ) {
      return existing;
    }
    throw new Error("Idempotency key was already used with different transaction details");
  }

  const reference = generateReference("EFK-BIL");

  const pendingTx = await prisma.$transaction(async (tx) => {
    const wallets = await tx.$queryRaw<Array<{ id: string; balanceKobo: bigint }>>`
      SELECT id, "balanceKobo" FROM "Wallet" WHERE "userId" = ${params.userId} FOR UPDATE
    `;
    const wallet = wallets[0];
    if (!wallet) throw new Error("Wallet not found");
    if (wallet.balanceKobo < params.amountKobo) throw new Error("Insufficient wallet balance");

    const newBalance = wallet.balanceKobo - params.amountKobo;
    await tx.wallet.update({
      where: { id: wallet.id },
      data: { balanceKobo: newBalance, ledgerBalanceKobo: newBalance }
    });

    const transaction = await tx.transaction.create({
      data: {
        reference,
        idempotencyKey: params.idempotencyKey,
        userId: params.userId,
        type: TxType.DEBIT_BILLS,
        status: "PENDING",
        amountKobo: params.amountKobo,
        feeKobo: 0n,
        narration: `${params.provider} ${params.category} (${params.customerId})`,
        counterpartyName: params.provider,
        counterpartyAcct: params.customerId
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

    return transaction;
  });

  const partnerRes = await paymentPartner.payBill({
    reference,
    category: params.category,
    provider: params.provider,
    customerId: params.customerId,
    amountKobo: params.amountKobo
  });

  return prisma.transaction.update({
    where: { id: pendingTx.id },
    data: { status: partnerRes.status, partnerRef: partnerRes.partnerRef }
  });
}

export async function creditVirtualAccountInflow(params: {
  accountNumber: string;
  amountKobo: bigint;
  partnerRef: string;
  senderName: string;
  senderBank: string;
  narration: string;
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
    const va = await tx.virtualAccount.findUnique({
      where: { accountNumber: params.accountNumber },
      include: { wallet: true }
    });
    if (!va) throw new Error("Unknown virtual account");

    const wallets = await tx.$queryRaw<Array<{ id: string; balanceKobo: bigint }>>`
      SELECT id, "balanceKobo" FROM "Wallet" WHERE id = ${va.walletId} FOR UPDATE
    `;
    const wallet = wallets[0];
    const newBalance = wallet.balanceKobo + params.amountKobo;

    await tx.wallet.update({
      where: { id: wallet.id },
      data: { balanceKobo: newBalance, ledgerBalanceKobo: newBalance }
    });

    const transaction = await tx.transaction.create({
      data: {
        reference: generateReference("EFK-IN"),
        userId: va.wallet.userId,
        type: TxType.CREDIT_INFLOW,
        status: "SUCCESS",
        amountKobo: params.amountKobo,
        feeKobo: 0n,
        narration: params.narration || `Inflow from ${params.senderName}`,
        counterpartyName: params.senderName,
        counterpartyBank: params.senderBank,
        counterpartyAcct: params.accountNumber,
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
