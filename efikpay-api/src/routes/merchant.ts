// src/routes/merchant.ts
import { Router } from "express";
import crypto from "crypto";
import { PrismaClient } from "@prisma/client";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { paymentPartner } from "../adapters/paymentPartner";

const router = Router();
const prisma = new PrismaClient();

router.get("/links", requireAuth, async (req: AuthRequest, res) => {
  try {
    paymentPartner.assertAvailable();
  } catch (err: any) {
    return res.status(503).json({ error: err.message });
  }

  const links = await prisma.paymentLink.findMany({
    where: { merchantId: req.user!.id },
    orderBy: { createdAt: "desc" }
  });

  return res.json({
    links: links.map((l) => ({
      ...l,
      amountKobo: l.amountKobo?.toString() ?? null,
      totalPaidKobo: l.totalPaidKobo.toString()
    }))
  });
});

router.post("/links", requireAuth, async (req: AuthRequest, res) => {
  try {
    paymentPartner.assertAvailable();
  } catch (err: any) {
    return res.status(503).json({ error: err.message });
  }

  const { title, amountNaira } = req.body;
  if (!title) return res.status(400).json({ error: "Title is required" });

  const slug = `efk-${crypto.randomBytes(4).toString("hex")}`;
  const amountKobo = amountNaira ? BigInt(Math.round(Number(amountNaira) * 100)) : null;

  const link = await prisma.paymentLink.create({
    data: {
      merchantId: req.user!.id,
      slug,
      title,
      amountKobo
    }
  });

  return res.status(201).json({
    link: {
      ...link,
      amountKobo: link.amountKobo?.toString() ?? null,
      totalPaidKobo: link.totalPaidKobo.toString()
    }
  });
});

export default router;
