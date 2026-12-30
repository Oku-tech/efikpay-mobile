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
    legacyHeaders: false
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

  return res.json({
    service: "EFIKPAY VENTURES API",
    status: "running",
    database: "connected",
    mode: process.env.NODE_ENV || "development",
    paymentRail: process.env.NODE_ENV === "production" ? "not_configured" : "sandbox"
  });
});

app.get("/", (_req, res) => {
  res.json({
    service: "EFIKPAY VENTURES API",
    status: "running",
    paymentRail: process.env.NODE_ENV === "production" ? "not_configured" : "sandbox",
    health: "/health"
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/wallet", walletRoutes);
app.use("/api/merchant", merchantRoutes);
app.use("/api/webhooks", webhookRoutes);

const PORT = Number(process.env.PORT || 4000);
app.listen(PORT, () => {
  console.log(`EFIKPAY API listening on port ${PORT}`);
});
