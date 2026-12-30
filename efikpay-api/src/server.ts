import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";

import authRoutes from "./routes/auth";
import walletRoutes from "./routes/wallet";
import merchantRoutes from "./routes/merchant";
import webhookRoutes from "./routes/webhooks";

const app = express();

app.use(helmet());
app.use(cors());
app.use(express.json({ limit: "1mb" }));

app.use(
  "/api/",
  rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false
  })
);

app.get("/health", (_req, res) => {
  res.json({
    service: "EFIKPAY VENTURES API",
    status: "operational",
    mode: process.env.NODE_ENV || "development"
  });
});

app.get("/", (_req, res) => {
  res.json({
    service: "EFIKPAY VENTURES API",
    status: "operational",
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
