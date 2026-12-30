const secret = process.env.JWT_SECRET;
const webhookSecret = process.env.PARTNER_WEBHOOK_SECRET;

if (!secret || secret.length < 32) {
  throw new Error("JWT_SECRET must be set to a secret of at least 32 characters");
}

if (!webhookSecret || webhookSecret.length < 32) {
  throw new Error("PARTNER_WEBHOOK_SECRET must be set to a secret of at least 32 characters");
}

export const JWT_SECRET = secret;
export const PARTNER_WEBHOOK_SECRET = webhookSecret;
