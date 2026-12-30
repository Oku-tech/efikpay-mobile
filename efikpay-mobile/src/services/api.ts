import * as SecureStore from "expo-secure-store";

// Change to your machine's LAN IP when testing on a physical device (e.g. http://192.168.1.50:4000/api)
const BASE_URL = "http://localhost:4000/api";

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = await SecureStore.getItemAsync("efikpay_token");
  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {})
    }
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || "Network request failed");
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

  upgradeKyc: (payload: { bvn?: string; nin?: string }) =>
    request<any>("/auth/kyc/upgrade", {
      method: "POST",
      body: JSON.stringify(payload)
    }),

  getDashboard: () => request<any>("/wallet/dashboard"),

  getBanks: () => request<{ banks: Array<{ code: string; name: string }> }>("/wallet/banks"),

  nameEnquiry: (bankCode: string, accountNumber: string) =>
    request<{ accountName: string }>("/wallet/name-enquiry", {
      method: "POST",
      body: JSON.stringify({ bankCode, accountNumber })
    }),

  transfer: (payload: any) =>
    request<{ transaction: any }>("/wallet/transfer", {
      method: "POST",
      body: JSON.stringify(payload)
    }),

  payBill: (payload: any) =>
    request<{ transaction: any }>("/wallet/bills", {
      method: "POST",
      body: JSON.stringify(payload)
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
