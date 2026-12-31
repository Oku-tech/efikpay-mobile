import crypto from "crypto";

export interface BankOption {
  code: string;
  name: string;
}

export interface SquadTransferOutcome {
  status: "PENDING" | "SUCCESS" | "FAILED";
  partnerRef: string;
  message?: string;
  nipReference?: string;
  metadata?: Record<string, unknown>;
}

export interface SquadUtilityLookupResult {
  service: "CABLE" | "ELECTRICITY" | "BETTING";
  provider: string;
  customerIdentifier: string;
  validationToken: string;
  customerName: string;
  minimumVendNaira?: number;
  maximumVendNaira?: number;
  meterType?: "prepaid" | "postpaid";
  address?: string;
  outstandingDebtNaira?: number;
  currentProduct?: {
    code: string;
    name: string;
    koboAmount: number;
    currency: string;
  };
}

export interface SquadBillProduct {
  code: string;
  name: string;
  koboAmount: number;
  currency: string;
}

export interface SquadDataBundle {
  planName: string;
  bundleValue: string;
  bundleValidity: string;
  bundleDescription: string;
  bundlePriceNaira: number;
  planCode: string;
  network: string;
}

export interface SquadBillVendOutcome {
  status: "PENDING" | "SUCCESS" | "FAILED";
  partnerRef: string;
  merchantReference?: string;
  message?: string;
  token?: string;
  totalUnits?: string;
  receiptNumber?: string;
  metadata?: Record<string, unknown>;
}

// Official NIP bank codes from Squad Transfer API docs (https://docs.squadco.com/Transfer-API/transfer-apis)
export const NIGERIAN_BANKS: BankOption[] = [
  { code: "000013", name: "GTBank Plc" },
  { code: "000014", name: "Access Bank" },
  { code: "000015", name: "Zenith Bank Plc" },
  { code: "000016", name: "First Bank of Nigeria" },
  { code: "000004", name: "United Bank for Africa" },
  { code: "100004", name: "OPay Digital Services" },
  { code: "100033", name: "PalmPay Limited" },
  { code: "090267", name: "Kuda Microfinance Bank" },
  { code: "110007", name: "Moniepoint (TeamApt)" },
  { code: "000003", name: "FCMB" },
  { code: "000007", name: "Fidelity Bank" },
  { code: "000008", name: "Polaris Bank" },
  { code: "000001", name: "Sterling Bank" },
  { code: "000017", name: "Wema Bank" },
  { code: "000018", name: "Union Bank" },
  { code: "000012", name: "Stanbic IBTC Bank" },
  { code: "000010", name: "Ecobank Nigeria" },
  { code: "000002", name: "Keystone Bank" },
  { code: "000011", name: "Unity Bank" },
  { code: "000006", name: "Jaiz Bank" },
  { code: "000023", name: "Providus Bank" },
  { code: "000025", name: "Titan Trust Bank" },
  { code: "000026", name: "TAJ Bank" },
  { code: "000027", name: "Globus Bank" },
  { code: "000029", name: "Lotus Bank" },
  { code: "000031", name: "Premium Trust Bank" },
  { code: "000034", name: "Signature Bank" },
  { code: "000036", name: "Optimus Bank" },
  { code: "000021", name: "Standard Chartered" },
  { code: "000022", name: "SunTrust Bank" },
  { code: "000009", name: "Citibank Nigeria" },
  { code: "090110", name: "VFD Microfinance Bank" },
  { code: "090551", name: "FairMoney MFB" },
  { code: "090286", name: "Safe Haven MFB" },
  { code: "090325", name: "Sparkle MFB" },
  { code: "090198", name: "RenMoney MFB" },
  { code: "090177", name: "LAPO MFB" },
  { code: "090281", name: "MintFinex MFB" },
  { code: "090455", name: "Mkobo MFB" },
  { code: "090194", name: "NIRSAL MFB" },
  { code: "100002", name: "Paga" },
  { code: "100022", name: "GoMoney" },
  { code: "100032", name: "NowNow Digital" },
  { code: "100039", name: "Titan-Paystack" },
  { code: "120001", name: "9Payment Service Bank" },
  { code: "120002", name: "HopePSB" },
  { code: "120003", name: "MoMo PSB" },
  { code: "120004", name: "SmartCash PSB" }
];

export const BILL_CATALOG = {
  AIRTIME: [
    { code: "MTN", name: "MTN" },
    { code: "AIRTEL", name: "Airtel" },
    { code: "GLO", name: "Glo" },
    { code: "9MOBILE", name: "9mobile" }
  ],
  DATA: [
    { code: "MTN", name: "MTN Data" },
    { code: "AIRTEL", name: "Airtel Data" },
    { code: "GLO", name: "Glo Data" },
    { code: "9MOBILE", name: "9mobile Data" }
  ],
  ELECTRICITY: [
    { code: "IE", name: "Ikeja Electric (IE)" },
    { code: "EKEDC", name: "Eko Electric (EKEDC)" },
    { code: "AEDC", name: "Abuja Electric (AEDC)" },
    { code: "IBEDC", name: "Ibadan Electric (IBEDC)" },
    { code: "PHED", name: "Port Harcourt (PHED)" },
    { code: "EEDC", name: "Enugu Electric (EEDC)" },
    { code: "BEDC", name: "Benin Electric (BEDC)" },
    { code: "KEDCO", name: "Kano Electric (KEDCO)" },
    { code: "KAEDC", name: "Kaduna Electric (KAEDC)" },
    { code: "JED", name: "Jos Electric (JED)" },
    { code: "YEDC", name: "Yola Electric (YEDC)" },
    { code: "APLE", name: "Aba Power (APLE)" }
  ],
  CABLE: [
    { code: "DSTV", name: "DStv" },
    { code: "GOTV", name: "GOtv" },
    { code: "STARTIMES", name: "Startimes" }
  ],
  BETTING: [
    { code: "BETKING", name: "BetKing" }
  ]
} as const;

export function isSquadConfigured(): boolean {
  return Boolean(process.env.SQUAD_SECRET_KEY?.trim());
}

export function getSquadBaseUrl(): string {
  const configured = process.env.SQUAD_BASE_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  const key = process.env.SQUAD_SECRET_KEY?.trim() || "";
  if (key.startsWith("sandbox_")) return "https://sandbox-api-d.squadco.com";
  return process.env.NODE_ENV === "production"
    ? "https://api-d.squadco.com"
    : "https://sandbox-api-d.squadco.com";
}

export function getSquadMode(): "live" | "squad_sandbox" | null {
  if (!isSquadConfigured()) return null;
  const key = process.env.SQUAD_SECRET_KEY!.trim();
  const baseUrl = getSquadBaseUrl().toLowerCase();
  if (baseUrl.includes("sandbox") || key.startsWith("sandbox_")) {
    return "squad_sandbox";
  }
  return "live";
}

function env(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is missing`);
  return value;
}

export function nairaStringToKobo(value: string | number): bigint {
  const raw = String(value).trim().replace(/,/g, "");
  if (!/^-?\d+(\.\d+)?$/.test(raw)) {
    throw new Error(`Invalid Naira amount: ${value}`);
  }
  const negative = raw.startsWith("-");
  const unsigned = negative ? raw.slice(1) : raw;
  const [nairaPart, koboPart = ""] = unsigned.split(".");
  const paddedKobo = (koboPart + "00").slice(0, 2);
  const kobo = BigInt(nairaPart) * 100n + BigInt(paddedKobo);
  return negative ? -kobo : kobo;
}

function formatSquadTransferRef(reference: string): string {
  const merchantId = env("SQUAD_MERCHANT_ID");
  const clean = reference.replace(/[^a-zA-Z0-9_-]/g, "");
  if (clean.startsWith(`${merchantId}_`)) return clean;
  return `${merchantId}_${clean}`;
}

async function squadFetch(path: string, init: RequestInit = {}, timeoutMs = 20000) {
  const res = await fetch(`${getSquadBaseUrl()}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${env("SQUAD_SECRET_KEY")}`,
      "Content-Type": "application/json",
      ...(init.headers || {})
    },
    signal: AbortSignal.timeout(timeoutMs)
  });
  const json: any = await res.json().catch(() => null);
  return { res, json };
}

function parseMetaObject(meta: unknown, metaJson: unknown): Record<string, unknown> {
  if (metaJson && typeof metaJson === "object") {
    return metaJson as Record<string, unknown>;
  }
  if (meta && typeof meta === "object") {
    return meta as Record<string, unknown>;
  }
  if (typeof meta === "string") {
    try {
      const parsed = JSON.parse(meta);
      if (parsed && typeof parsed === "object") return parsed as Record<string, unknown>;
    } catch {
      return { rawMeta: meta };
    }
  }
  return {};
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
  const { res, json } = await squadFetch("/virtual-account", {
    method: "POST",
    body: JSON.stringify({
      ...customer,
      beneficiary_account: env("SQUAD_BENEFICIARY_ACCOUNT")
    })
  });
  const data = json?.data;
  if (!res.ok || !json?.success || !data?.virtual_account_number) {
    throw new Error(json?.message || "Squad could not create the virtual account");
  }
  return {
    partnerName: "GTBank (Squad)",
    bankCode: String(data.bank_code || "058"),
    accountNumber: String(data.virtual_account_number),
    accountName: `${data.first_name || customer.first_name} ${data.last_name || customer.last_name}`.trim(),
    partnerRef: String(data.customer_identifier || customer.customer_identifier)
  };
}

export async function createSquadBusinessAccount(business: {
  customer_identifier: string;
  business_name: string;
  mobile_num: string;
  bvn: string;
}) {
  const { res, json } = await squadFetch("/virtual-account/business", {
    method: "POST",
    body: JSON.stringify({
      ...business,
      beneficiary_account: env("SQUAD_BENEFICIARY_ACCOUNT")
    })
  });
  const data = json?.data;
  if (!res.ok || !json?.success || !data?.virtual_account_number) {
    throw new Error(json?.message || "Squad could not create the business virtual account");
  }
  return {
    partnerName: "GTBank (Squad)",
    bankCode: String(data.bank_code || "058"),
    accountNumber: String(data.virtual_account_number),
    accountName: business.business_name,
    partnerRef: String(data.customer_identifier || business.customer_identifier)
  };
}

// True only if the alert was signed with your Squad secret key (webhook v2/v3)
export function isFromSquad(body: any, signature?: string): boolean {
  const secret = process.env.SQUAD_SECRET_KEY?.trim();
  if (!secret || !body || !signature) return false;
  const required = [
    body.transaction_reference,
    body.virtual_account_number,
    body.currency,
    body.principal_amount,
    body.settled_amount,
    body.customer_identifier
  ];
  if (required.some((v) => v === undefined || v === null || v === "")) {
    return false;
  }
  const text = required.join("|");
  const expected = crypto
    .createHmac("sha512", secret)
    .update(text)
    .digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature.trim().toLowerCase());
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function lookupSquadBankAccount(bankCode: string, accountNumber: string) {
  if (!bankCode || !/^\d{10}$/.test(accountNumber)) {
    throw new Error("Enter a valid bank and 10-digit account number");
  }
  const { res, json } = await squadFetch("/payout/account/lookup", {
    method: "POST",
    body: JSON.stringify({
      bank_code: bankCode,
      account_number: accountNumber
    })
  });
  const data = json?.data;
  if (!res.ok || !json?.success || !data?.account_name) {
    throw new Error(json?.message || "Could not verify recipient account name");
  }
  return {
    bankCode,
    accountNumber: String(data.account_number || accountNumber),
    accountName: String(data.account_name)
  };
}

export async function initiateSquadTransfer(params: {
  reference: string;
  bankCode: string;
  accountNumber: string;
  accountName: string;
  amountKobo: bigint;
  narration?: string;
}): Promise<SquadTransferOutcome> {
  const partnerRef = formatSquadTransferRef(params.reference);
  try {
    const { res, json } = await squadFetch(
      "/payout/transfer",
      {
        method: "POST",
        body: JSON.stringify({
          transaction_reference: partnerRef,
          amount: params.amountKobo.toString(),
          bank_code: params.bankCode,
          account_number: params.accountNumber,
          account_name: params.accountName,
          currency_id: "NGN",
          remark: (params.narration || `Transfer to ${params.accountName}`).slice(0, 120)
        })
      },
      30000
    );

    const data = json?.data || {};
    const nipRef = data?.nip_transaction_reference ? String(data.nip_transaction_reference) : undefined;

    if (res.status === 200 && json?.success && nipRef) {
      return {
        status: "SUCCESS",
        partnerRef,
        nipReference: nipRef,
        message: data?.response_description || json?.message || "Transfer completed",
        metadata: {
          nipTransactionReference: nipRef,
          destinationInstitutionName: data?.destination_institution_name || null
        }
      };
    }

    // Per Squad docs: 424 timeout/uncertain, 5xx, or 200 without session ID MUST stay PENDING and be requeried
    if (res.status === 424 || res.status === 408 || res.status >= 500 || (res.status === 200 && json?.success && !nipRef)) {
      return {
        status: "PENDING",
        partnerRef,
        message: json?.message || "Transfer is processing. Please check status shortly."
      };
    }

    // Definitive rejection codes (400, 404, 412 reversed, 422 unprocessed, 401/403 auth)
    return {
      status: "FAILED",
      partnerRef,
      message: json?.message || "Transfer was declined by payment rail"
    };
  } catch (err: any) {
    // Network abort or timeout after sending payout MUST stay PENDING to avoid double-refunding a settled payout
    return {
      status: "PENDING",
      partnerRef,
      message: err?.message || "Network timeout while confirming transfer; status check required."
    };
  }
}

export async function requerySquadTransfer(partnerRef: string): Promise<SquadTransferOutcome> {
  const { res, json } = await squadFetch("/payout/requery", {
    method: "POST",
    body: JSON.stringify({ transaction_reference: partnerRef })
  });
  const data = json?.data || {};
  const nipRef = data?.nip_transaction_reference ? String(data.nip_transaction_reference) : undefined;
  const responseCode = String(data?.response_code || "");
  const responseDesc = String(data?.response_description || json?.message || "");

  if (res.ok && json?.success && (responseCode === "000" || Boolean(nipRef))) {
    return {
      status: "SUCCESS",
      partnerRef,
      nipReference: nipRef,
      message: responseDesc || "Transfer successful",
      metadata: {
        nipTransactionReference: nipRef || null,
        responseCode: responseCode || null,
        destinationInstitutionName: data?.destination_institution_name || null
      }
    };
  }

  if (res.status === 412 || res.status === 404 || res.status === 422) {
    return {
      status: "FAILED",
      partnerRef,
      message: responseDesc || "Transfer failed or was reversed"
    };
  }

  if (res.ok && responseCode && responseCode !== "000" && responseCode !== "09" && responseCode !== "301") {
    return {
      status: "FAILED",
      partnerRef,
      message: responseDesc || `Transfer failed (code ${responseCode})`
    };
  }

  return {
    status: "PENDING",
    partnerRef,
    message: responseDesc || "Transfer still pending confirmation"
  };
}

export async function getSquadDataBundles(network: string): Promise<SquadDataBundle[]> {
  const normalized = network.toUpperCase().replace(/\s+DATA$/i, "").trim();
  const { res, json } = await squadFetch(`/vending/data-bundles?network=${encodeURIComponent(normalized)}`);
  if (!res.ok || !json?.success || !Array.isArray(json?.data)) {
    throw new Error(json?.message || "Could not load data bundles");
  }
  return json.data.map((item: any) => ({
    planName: String(item.plan_name || "").trim(),
    bundleValue: String(item.bundle_value || "").trim(),
    bundleValidity: String(item.bundle_validity || "").trim(),
    bundleDescription: String(item.bundle_description || "").trim(),
    bundlePriceNaira: Number(item.bundle_price || 0),
    planCode: String(item.plan_code || "").trim(),
    network: String(item.network || normalized).trim()
  }));
}

export async function vendSquadAirtime(params: {
  phoneNumber: string;
  amountNaira: number;
  reference: string;
}): Promise<SquadBillVendOutcome> {
  const amount = Math.round(params.amountNaira);
  if (amount < 50) throw new Error("Minimum airtime amount is ₦50.00");

  try {
    const { res, json } = await squadFetch(
      "/vending/purchase/airtime",
      {
        method: "POST",
        body: JSON.stringify({
          phone_number: params.phoneNumber,
          amount
        })
      },
      30000
    );
    const data = json?.data || {};
    const statusRaw = String(data?.status || "").toLowerCase();
    const meta = parseMetaObject(data?.meta, data?.meta_json);
    const partnerRef = String(data?.reference || data?.transaction_id || params.reference);

    if (res.ok && json?.success) {
      return {
        status: statusRaw === "success" ? "SUCCESS" : statusRaw === "failed" ? "FAILED" : "PENDING",
        partnerRef,
        merchantReference: partnerRef,
        message: String(meta?.message || json?.message || "Airtime request submitted"),
        metadata: { ...meta, squadReference: partnerRef }
      };
    }

    if (res.status >= 500 || res.status === 408 || res.status === 424) {
      return {
        status: "PENDING",
        partnerRef,
        merchantReference: partnerRef,
        message: json?.message || "Airtime transaction is processing"
      };
    }

    return {
      status: "FAILED",
      partnerRef,
      message: json?.message || "Airtime purchase failed"
    };
  } catch (err: any) {
    return {
      status: "PENDING",
      partnerRef: params.reference,
      message: err?.message || "Airtime request timed out; please check status"
    };
  }
}

export async function vendSquadData(params: {
  phoneNumber: string;
  planCode: string;
  amountNaira: number;
  reference: string;
}): Promise<SquadBillVendOutcome> {
  try {
    const { res, json } = await squadFetch(
      "/vending/purchase/data",
      {
        method: "POST",
        body: JSON.stringify({
          phone_number: params.phoneNumber,
          amount: Math.round(params.amountNaira),
          plan_code: params.planCode
        })
      },
      30000
    );
    const data = json?.data || {};
    const statusRaw = String(data?.status || "").toLowerCase();
    const meta = parseMetaObject(data?.meta, data?.meta_json);
    const partnerRef = String(data?.reference || data?.transaction_id || params.reference);

    if (res.ok && json?.success) {
      return {
        status: statusRaw === "success" ? "SUCCESS" : statusRaw === "failed" ? "FAILED" : "PENDING",
        partnerRef,
        merchantReference: partnerRef,
        message: String(meta?.message || json?.message || "Data purchase submitted"),
        metadata: { ...meta, squadReference: partnerRef, planCode: params.planCode }
      };
    }

    if (res.status >= 500 || res.status === 408 || res.status === 424) {
      return {
        status: "PENDING",
        partnerRef,
        merchantReference: partnerRef,
        message: json?.message || "Data purchase is processing"
      };
    }

    return {
      status: "FAILED",
      partnerRef,
      message: json?.message || "Data purchase failed"
    };
  } catch (err: any) {
    return {
      status: "PENDING",
      partnerRef: params.reference,
      message: err?.message || "Data purchase timed out; please check status"
    };
  }
}

export async function getSquadBillProducts(
  service: "CABLE" | "ELECTRICITY",
  provider: string
): Promise<SquadBillProduct[]> {
  const { res, json } = await squadFetch(
    `/vending/bills/products?service=${encodeURIComponent(service)}&provider=${encodeURIComponent(provider.toUpperCase())}`
  );
  // Squad's docs show data.data.products OR data.products depending on gateway wrapper
  const products = json?.data?.data?.products || json?.data?.products;
  if (!res.ok || !json?.success || !Array.isArray(products)) {
    throw new Error(json?.message || "Could not load products for provider");
  }
  return products.map((p: any) => ({
    code: String(p.code),
    name: String(p.name),
    koboAmount: Number(p.kobo_amount || 0),
    currency: String(p.currency || "NGN")
  }));
}

export async function lookupSquadUtility(params: {
  service: "CABLE" | "ELECTRICITY" | "BETTING";
  provider: string;
  customerIdentifier: string;
  meterType?: "prepaid" | "postpaid";
}): Promise<SquadUtilityLookupResult> {
  const pathMap = {
    CABLE: "cabletv",
    ELECTRICITY: "electricity",
    BETTING: "betting"
  } as const;

  const body: Record<string, unknown> = {
    service: params.service,
    provider: params.provider.toUpperCase(),
    customer_identifier: params.customerIdentifier.trim()
  };

  if (params.service === "ELECTRICITY") {
    body.context = { meter_type: params.meterType || "prepaid" };
  }

  const { res, json } = await squadFetch(`/vending/bills/lookup/${pathMap[params.service]}`, {
    method: "POST",
    body: JSON.stringify(body)
  });

  const data = json?.data?.data || json?.data;
  if (!res.ok || !json?.success || !data?.validation_token) {
    throw new Error(json?.message || "Customer validation failed");
  }

  return {
    service: params.service,
    provider: String(data.provider || params.provider.toUpperCase()),
    customerIdentifier: String(data.customer_identifier || params.customerIdentifier),
    validationToken: String(data.validation_token),
    customerName: String(data.customer_name || data.account_name || params.customerIdentifier),
    minimumVendNaira: data.minimum_vend !== undefined ? Number(data.minimum_vend) : undefined,
    maximumVendNaira: data.maximum_vend !== undefined ? Number(data.maximum_vend) : undefined,
    meterType: data.meter_type,
    address: data.address ? String(data.address) : undefined,
    outstandingDebtNaira: data.outstanding_debt !== undefined ? Number(data.outstanding_debt) : undefined,
    currentProduct: data.current_product
      ? {
          code: String(data.current_product.code || ""),
          name: String(data.current_product.name || ""),
          koboAmount: Number(data.current_product.kobo_amount || 0),
          currency: String(data.current_product.currency || "NGN")
        }
      : undefined
  };
}

export async function vendSquadUtility(params: {
  validationToken: string;
  service: "CABLE" | "ELECTRICITY" | "BETTING";
  amountKobo: bigint;
  productCode?: string;
  customerPhone: string;
  customerEmail: string;
  reference: string;
}): Promise<SquadBillVendOutcome> {
  const payload: Record<string, unknown> = {
    validation_token: params.validationToken,
    service: params.service,
    amount: Number(params.amountKobo),
    customer: {
      phone_number: params.customerPhone,
      email: params.customerEmail
    }
  };

  if (params.service === "CABLE") {
    if (!params.productCode) {
      throw new Error("A Cable TV bouquet/product must be selected");
    }
    payload.products = [{ code: params.productCode }];
  }

  try {
    const { res, json } = await squadFetch(
      "/vending/bills/vend",
      {
        method: "POST",
        body: JSON.stringify(payload)
      },
      30000
    );

    const data = json?.data || {};
    const meta = parseMetaObject(data?.meta, data?.meta_json);
    const merchantReference = meta?.merchant_reference ? String(meta.merchant_reference) : undefined;
    const partnerRef = merchantReference || String(data?.reference || params.reference);
    const processedStatus = String(meta?.processed_status || data?.status || "").toUpperCase();

    if (res.status === 200 && json?.success && processedStatus === "SUCCESS") {
      const token = meta?.token || data?.value_reference;
      return {
        status: "SUCCESS",
        partnerRef,
        merchantReference,
        message: json?.message || "Payment completed successfully",
        token: token ? String(token) : undefined,
        totalUnits: meta?.total_units ? String(meta.total_units) : undefined,
        receiptNumber: meta?.receipt_number ? String(meta.receipt_number) : undefined,
        metadata: {
          service: params.service,
          provider: meta?.provider || null,
          token: token ? String(token) : null,
          totalUnits: meta?.total_units ? String(meta.total_units) : null,
          receiptNumber: meta?.receipt_number ? String(meta.receipt_number) : null,
          accountId: meta?.account_id || meta?.customer_identifier || null,
          customerName: meta?.customer_name || meta?.account_name || null,
          bouquet: meta?.bouquet || null,
          merchantReference: merchantReference || null,
          squadReference: data?.reference || null
        }
      };
    }

    if (
      res.status === 202 ||
      res.status === 408 ||
      res.status === 424 ||
      res.status >= 500 ||
      processedStatus === "PENDING"
    ) {
      return {
        status: "PENDING",
        partnerRef,
        merchantReference,
        message: json?.message || "Purchase is pending confirmation",
        metadata: {
          service: params.service,
          merchantReference: merchantReference || partnerRef,
          squadReference: data?.reference || null
        }
      };
    }

    return {
      status: "FAILED",
      partnerRef,
      merchantReference,
      message: json?.message || "Utility purchase was rejected"
    };
  } catch (err: any) {
    return {
      status: "PENDING",
      partnerRef: params.reference,
      message: err?.message || "Purchase timed out; please check status before retrying"
    };
  }
}

export async function getSquadVendingStatus(merchantReference: string, isAirtimeOrData = false): Promise<SquadBillVendOutcome> {
  if (isAirtimeOrData) {
    const { res, json } = await squadFetch(
      `/vending/transactions?page=1&perPage=5&action=debit&reference=${encodeURIComponent(merchantReference)}`
    );
    const row = json?.data?.rows?.[0];
    if (!res.ok || !json?.success || !row) {
      return {
        status: "PENDING",
        partnerRef: merchantReference,
        message: json?.message || "Transaction status not yet available"
      };
    }
    const statusRaw = String(row.status || "").toLowerCase();
    const meta = parseMetaObject(row.meta, row.meta_json);
    return {
      status: statusRaw === "success" ? "SUCCESS" : statusRaw === "failed" ? "FAILED" : "PENDING",
      partnerRef: String(row.reference || merchantReference),
      merchantReference,
      message: String(meta?.message || `Transaction is ${statusRaw}`),
      metadata: meta
    };
  }

  const { res, json } = await squadFetch(`/vending/transactions/${encodeURIComponent(merchantReference)}`);
  const tx = json?.data?.transaction || json?.data;
  const processedStatus = String(tx?.processed_status || "").toUpperCase();

  if (res.status === 200 && processedStatus === "SUCCESS") {
    const details = tx?.details || {};
    const token = tx?.token || details?.token;
    return {
      status: "SUCCESS",
      partnerRef: merchantReference,
      merchantReference,
      message: json?.message || "Transaction confirmed successful",
      token: token ? String(token) : undefined,
      totalUnits: tx?.total_units || details?.total_units ? String(tx?.total_units || details?.total_units) : undefined,
      receiptNumber: tx?.receipt_number || details?.receipt_number ? String(tx?.receipt_number || details?.receipt_number) : undefined,
      metadata: {
        processedStatus,
        token: token ? String(token) : null,
        totalUnits: tx?.total_units || details?.total_units || null,
        receiptNumber: tx?.receipt_number || details?.receipt_number || null,
        nextRetryAt: tx?.next_retry_at || null
      }
    };
  }

  if (processedStatus === "FAILED" || processedStatus === "REVERSED") {
    return {
      status: "FAILED",
      partnerRef: merchantReference,
      merchantReference,
      message: json?.message || "Transaction failed"
    };
  }

  return {
    status: "PENDING",
    partnerRef: merchantReference,
    merchantReference,
    message: json?.message || "Transaction is still pending confirmation",
    metadata: { nextRetryAt: tx?.next_retry_at || null }
  };
}
