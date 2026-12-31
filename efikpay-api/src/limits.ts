const naira = (n: number) => BigInt(n) * BigInt(100); // amounts in kobo

export const TIERS = {
  TIER_1: { depositMax: naira(50000), dailyPayout: naira(50000), maxBalance: naira(300000) },
  TIER_2: { depositMax: naira(200000), dailyPayout: naira(200000), maxBalance: naira(500000) },
  TIER_3: { depositMax: null, dailyPayout: naira(5000000), maxBalance: null },
};
export type Tier = keyof typeof TIERS;

export function walletNumber(phone: string): string {
  const local = phone.replace(/\D/g, "").replace(/^(234|0)/, "");
  if (local.length !== 10) throw new Error("Invalid Nigerian phone number");
  return local;
}

// false means HOLD the money for review; never discard a real payment
export function canReceive(tier: Tier, balance: bigint, amount: bigint): boolean {
  const t = TIERS[tier];
  return amount > BigInt(0) &&
    (t.depositMax === null || amount <= t.depositMax) &&
    (t.maxBalance === null || balance + amount <= t.maxBalance);
}

export function canPayOut(tier: Tier, balance: bigint, spentToday: bigint, amount: bigint): boolean {
  return amount > BigInt(0) && amount <= balance &&
    spentToday + amount <= TIERS[tier].dailyPayout;
}
