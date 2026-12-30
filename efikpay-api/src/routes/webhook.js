// src/routes/webhooks.ts
import { Router } from "express";
import crypto from "crypto";
import { creditVirtualAccountInflow } from "../services/ledgerService";

const router = Router();

/**
 * Receives Virtual Account Settlement notifications from the licensed PSP / Bank Partner.
 * Verifies HMAC-SHA512 signature before crediting any wallet.
 */
router.post("/partner-settlement", async (req, res) => {
  const secret = process.env.PARTNER_WEBHOOK_SECRET || "dev_webhook_secret";
  const signature = req.headers["x-partner-signature"] as string | undefined;

  const computed = crypto
    .createHmac("sha512", secret)
    .update(JSON.stringify(req.body))
    .digest("hex");

  if (!signature || signature !== computed) {
    return res.status(401).json({ error: "Invalid webhook signature" });
  }

  try {
    const { accountNumber, amountKobo, partnerRef, senderName, senderBank, narration } = req.body;
    await creditVirtualAccountInflow({
      accountNumber,
      amountKobo: BigInt(amountKobo),
      partnerRef,
      senderName,
      senderBank,
      narration
    });
    return res.status(200).json({ received: true });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

export default router;
