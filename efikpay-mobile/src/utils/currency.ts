// src/utils/currency.ts
export function formatNairaFromKobo(koboStr: string | number | bigint): string {
  const kobo = Number(koboStr || 0);
  const naira = kobo / 100;
  return `₦${naira.toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

export function createIdempotencyKey(): string {
  return `efk_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}
