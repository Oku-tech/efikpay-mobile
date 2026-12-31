import { Request, Router } from "express";
import crypto from "crypto";
import { creditVirtualAccountInflow } from "../services/ledgerService";
import { assertPaymentPartnerAvailable, getPaymentRailMode } from "../adapters/paymentPartner";
import { isFromSquad, nairaStringToKobo } from "../adapters/squad";
import { PARTNER_WEBHOOK_SECRET } from "../runtimeConfig";

const router = Router();

// Live / Sandbox Squad Virtual Account Webhook (v2/v3)
router.post("/squad", async (req: Request, res) => {
  const signature = req.headers["x-squad-signature"];
  const supplied = typeof signature === "string" ? signature : undefined;

  if (!isFromSquad(req.body, supplied)) {
    return res.status(401).json({
      response_code: 400,
      transaction_reference: req.body?.transaction_reference || "",
      response_description: "Invalid webhook signature"
    });
  }

  try {
    const body = req.body || {};
    const txRef = String(body.transaction_reference || "");
    const indicator = String(body.transaction_indicator || "C").toUpperCase();
    const currency = String(body.currency || "NGN").toUpperCase();

    if (indicator !== "C" || currency !== "NGN") {
      return res.status(200).json({
        response_code: 200,
        transaction_reference: txRef,
        response_description: "Ignored non-NGN-credit event"
      });
    }

    const amountKobo = nairaStringToKobo(body.settled_amount ?? body.principal_amount);
    const frozenRef = body.meta?.freeze_transaction_ref || null;
    const freezeReason = body.meta?.reason_for_frozen_transaction || null;

    await creditVirtualAccountInflow({
      accountNumber: body.virtual_account_number ? String(body.virtual_account_number) : undefined,
      customerIdentifier: body.customer_identifier ? String(body.customer_identifier) : undefined,
      amountKobo,
      partnerRef: txRef,
      senderName: String(body.sender_name || "Bank Transfer"),
      senderBank: "NIP Transfer",
      narration: String(body.remarks || `Inflow from ${body.sender_name || "Bank Transfer"}`),
      frozenRef: frozenRef ? String(frozenRef) : null,
      freezeReason: freezeReason ? String(freezeReason) : null
    });

    return res.status(200).json({
      response_code: 200,
      transaction_reference: txRef,
      response_description: "Success"
    });
  } catch (err: any) {
    console.error("Squad webhook processing failed:", err?.message);
    return res.status(500).json({
      response_code: 500,
      transaction_reference: req.body?.transaction_reference || "",
      response_description: err?.message || "System malfunction"
    });
  }
});

// Local sandbox-only generic webhook (disabled in live & production)
router.post("/partner-settlement", async (req: Request & { rawBody?: Buffer }, res) => {
  if (getPaymentRailMode() !== "sandbox") {
    return res.status(403).json({ error: "Sandbox webhook endpoint is disabled" });
  }

  try {
    assertPaymentPartnerAvailable();
  } catch (err: any) {
    return res.status(503).json({ error: err.message });
  }

  const signature = req.headers["x-partner-signature"];
  const supplied = typeof signature === "string" ? Buffer.from(signature, "hex") : Buffer.alloc(0);
  const computed = crypto.createHmac("sha512", PARTNER_WEBHOOK_SECRET).update(req.rawBody || Buffer.alloc(0)).digest();
  if (supplied.length !== computed.length || !crypto.timingSafeEqual(supplied, computed)) {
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
