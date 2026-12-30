import { Request, Router } from "express";
import crypto from "crypto";
import { creditVirtualAccountInflow } from "../services/ledgerService";
import { assertPaymentPartnerAvailable } from "../adapters/paymentPartner";
import { PARTNER_WEBHOOK_SECRET } from "../runtimeConfig";

const router = Router();

router.post("/partner-settlement", async (req: Request & { rawBody?: Buffer }, res) => {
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
