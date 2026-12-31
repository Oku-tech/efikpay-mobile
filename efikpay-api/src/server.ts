import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { PrismaClient } from "@prisma/client";

import authRoutes from "./routes/auth";
import walletRoutes from "./routes/wallet";
import merchantRoutes from "./routes/merchant";
import webhookRoutes from "./routes/webhooks";

const app = express();
const prisma = new PrismaClient();

// Required behind Render's reverse proxy so client IPs and rate limits work accurately
app.set("trust proxy", 1);

app.use(helmet());
app.use(cors());
app.use(express.json({
  limit: "1mb",
  verify: (req, _res, body) => {
    (req as express.Request & { rawBody?: Buffer }).rawBody = Buffer.from(body);
  }
}));

app.use(
  "/api/",
  rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => req.path.startsWith("/webhooks/squad")
  })
);

app.get("/health", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    return res.status(503).json({
      service: "EFIKPAY VENTURES API",
      status: "unavailable",
      database: "unavailable"
    });
  }

  const { getPaymentRailMode } = await import("./adapters/paymentPartner");
  const { getSquadBaseUrl } = await import("./adapters/squad");
  const paymentRail = getPaymentRailMode();
  const hasSecretKey = Boolean(process.env.SQUAD_SECRET_KEY?.trim());
  const hasMerchantId = Boolean(process.env.SQUAD_MERCHANT_ID?.trim());
  const hasBeneficiaryAccount = Boolean(process.env.SQUAD_BENEFICIARY_ACCOUNT?.trim());

  return res.json({
    service: "EFIKPAY VENTURES API",
    status: "running",
    database: "connected",
    mode: process.env.NODE_ENV || "development",
    paymentRail,
    squad: {
      baseUrl: getSquadBaseUrl(),
      secretKeyConfigured: hasSecretKey,
      merchantIdConfigured: hasMerchantId,
      beneficiaryAccountConfigured: hasBeneficiaryAccount
    },
    capabilities: {
      virtualAccounts: paymentRail !== "not_configured" && (!hasSecretKey || hasBeneficiaryAccount),
      transfers: paymentRail !== "not_configured" && (!hasSecretKey || hasMerchantId),
      bills: paymentRail !== "not_configured",
      betting: paymentRail !== "not_configured"
    }
  });
});

app.get("/", async (_req, res) => {
  const { getPaymentRailMode } = await import("./adapters/paymentPartner");
  res.json({
    service: "EFIKPAY VENTURES API",
    status: "running",
    paymentRail: getPaymentRailMode(),
    health: "/health"
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/wallet", walletRoutes);
app.use("/api/merchant", merchantRoutes);
app.use("/api/webhooks", webhookRoutes);

app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error("Unhandled API error:", err?.message || err);
  res.status(err?.status || 500).json({ error: err?.message || "Internal server error" });
});

const PORT = Number(process.env.PORT || 4000);
app.listen(PORT, () => {
  console.log(`EFIKPAY API listening on port ${PORT}`);
});
