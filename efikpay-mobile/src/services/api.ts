// efikpay-mobile/src/services/api.ts
import { storage } from "../utils/storage";

const BASE_URL = process.env.EXPO_PUBLIC_API_URL || "https://efikpay-api-7eg0.onrender.com/api";

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = await storage.getItem("efikpay_token");
  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {})
    }
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  login: (email: string, password: string) =>
    request<{ token: string; user: any }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password })
    }),
  register: (payload: any) =>
    request<{ token: string; user: any }>("/auth/register", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  upgradeKyc: (payload: {
    middleName?: string;
    bvn?: string;
    dob?: string;
    gender?: "1" | "2";
    address?: string;
  }) =>
    request<any>("/auth/kyc/upgrade", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  createVirtualAccount: (payload: {
    middleName?: string;
    bvn?: string;
    dob?: string;
    gender?: "1" | "2";
    address?: string;
  }) =>
    request<{ virtualAccount: any }>("/wallet/virtual-account", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  getDashboard: () => request<any>("/wallet/dashboard"),
  getBanks: () => request<{ banks: Array<{ code: string; name: string }> }>("/wallet/banks"),
  nameEnquiry: (bankCode: string, accountNumber: string) =>
    request<{ accountName: string; accountNumber: string; bankCode: string }>("/wallet/name-enquiry", {
      method: "POST",
      body: JSON.stringify({ bankCode, accountNumber })
    }),
  transfer: (payload: any) =>
    request<{ transaction: any }>("/wallet/transfer", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  getBillCatalog: () => request<{ catalog: Record<string, Array<{ code: string; name: string }>>; paymentRail: string }>("/wallet/bills/catalog"),
  getDataBundles: (network: string) =>
    request<{ bundles: Array<{ planName: string; bundleValue: string; bundleValidity: string; bundleDescription: string; bundlePriceNaira: number; planCode: string; network: string }> }>(
      `/wallet/bills/data-bundles?network=${encodeURIComponent(network)}`
    ),
  getBillProducts: (service: "CABLE" | "ELECTRICITY", provider: string) =>
    request<{ products: Array<{ code: string; name: string; koboAmount: number; currency: string }> }>(
      `/wallet/bills/products?service=${encodeURIComponent(service)}&provider=${encodeURIComponent(provider)}`
    ),
  lookupBill: (payload: {
    service: "CABLE" | "ELECTRICITY" | "BETTING";
    provider: string;
    customerIdentifier: string;
    meterType?: "prepaid" | "postpaid";
  }) =>
    request<{
      service: string;
      provider: string;
      customerIdentifier: string;
      validationToken: string;
      customerName: string;
      minimumVendNaira?: number;
      maximumVendNaira?: number;
      meterType?: string;
      address?: string;
      outstandingDebtNaira?: number;
      currentProduct?: { code: string; name: string; koboAmount: number; currency: string };
    }>("/wallet/bills/lookup", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  payBill: (payload: any) =>
    request<{ transaction: any }>("/wallet/bills", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  getTransactions: (limit = 50) =>
    request<{ transactions: any[] }>(`/wallet/transactions?limit=${limit}`),
  requeryTransaction: (transactionId: string) =>
    request<{ transaction: any }>(`/wallet/transactions/${encodeURIComponent(transactionId)}/requery`, {
      method: "POST"
    }),
  simulateInflow: (amountNaira: number) =>
    request<{ transaction: any }>("/wallet/sandbox/simulate-inflow", {
      method: "POST",
      body: JSON.stringify({ amountNaira })
    }),
  getMerchantLinks: () => request<{ links: any[] }>("/merchant/links"),
  createMerchantLink: (title: string, amountNaira?: number) =>
    request<{ link: any }>("/merchant/links", {
      method: "POST",
      body: JSON.stringify({ title, amountNaira })
    })
};
