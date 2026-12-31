import crypto from "crypto";

function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is missing`);
  return value;
}

export async function createSquadAccount(customer: {
  customer_identifier: string;
  first_name: string;
  middle_name: string;
  last_name: string;
  mobile_num: string;
  email: string;
  bvn: string;
  dob: string; // mm/dd/yyyy
  gender: "1" | "2"; // 1 male, 2 female
  address: string;
}) {
  const res = await fetch(`${env("SQUAD_BASE_URL")}/virtual-account`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env("SQUAD_SECRET_KEY")}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      ...customer,
      beneficiary_account: env("SQUAD_BENEFICIARY_ACCOUNT"),
    }),
    signal: AbortSignal.timeout(15000),
  });
  const json: any = await res.json().catch(() => null);
  const data = json?.data;
  if (!res.ok || !json?.success || !data?.virtual_account_number) {
    throw new Error(json?.message || "Squad could not create the account");
  }
  return {
    partnerName: "SQUAD",
    bankCode: String(data.bank_code),
    accountNumber: String(data.virtual_account_number),
    accountName: `${data.first_name} ${data.last_name}`,
    partnerRef: customer.customer_identifier,
  };
}

// True only if the alert was signed with your secret key (webhook v2/v3)
export function isFromSquad(body: any, signature?: string): boolean {
  const text = [
    body.transaction_reference,
    body.virtual_account_number,
    body.currency,
    body.principal_amount,
    body.settled_amount,
    body.customer_identifier,
  ].join("|");
  const expected = crypto
    .createHmac("sha512", env("SQUAD_SECRET_KEY"))
    .update(text)
    .digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from((signature || "").toLowerCase());
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
