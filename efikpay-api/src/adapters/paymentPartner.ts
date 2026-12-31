import crypto from "crypto";
import {
  BILL_CATALOG,
  NIGERIAN_BANKS,
  SquadBillProduct,
  SquadBillVendOutcome,
  SquadDataBundle,
  SquadTransferOutcome,
  SquadUtilityLookupResult,
  createSquadAccount,
  createSquadBusinessAccount,
  getSquadBillProducts,
  getSquadDataBundles,
  getSquadMode,
  getSquadVendingStatus,
  initiateSquadTransfer,
  isSquadConfigured,
  lookupSquadBankAccount,
  lookupSquadUtility,
  requerySquadTransfer,
  vendSquadAirtime,
  vendSquadData,
  vendSquadUtility
} from "./squad";

export type PaymentRailMode = "live" | "squad_sandbox" | "sandbox" | "not_configured";
export type BillCategory = "AIRTIME" | "DATA" | "ELECTRICITY" | "CABLE" | "BETTING";

export class PartnerUnavailableError extends Error {
  constructor(message = "Payment services are unavailable until Squad credentials are configured") {
    super(message);
    this.name = "PartnerUnavailableError";
  }
}

export function getPaymentRailMode(): PaymentRailMode {
  const squadMode = getSquadMode();
  if (squadMode) return squadMode;
  if (process.env.NODE_ENV === "production") return "not_configured";
  return "sandbox";
}

export function assertPaymentPartnerAvailable() {
  if (getPaymentRailMode() === "not_configured") {
    throw new PartnerUnavailableError();
  }
}

export interface PartnerTransferResult extends SquadTransferOutcome {}

export const paymentPartner = {
  getMode: getPaymentRailMode,
  assertAvailable: assertPaymentPartnerAvailable,
  getBillCatalog: () => BILL_CATALOG,

  async getSupportedBanks() {
    assertPaymentPartnerAvailable();
    if (isSquadConfigured()) {
      return NIGERIAN_BANKS;
    }
    return [
      { code: "999", name: "EFIKPAY Sandbox Bank" },
      ...NIGERIAN_BANKS.slice(0, 12)
    ];
  },

  async resolveAccountName(bankCode: string, accountNumber: string) {
    assertPaymentPartnerAvailable();
    if (isSquadConfigured()) {
      return lookupSquadBankAccount(bankCode, accountNumber);
    }
    if (!bankCode || !/^\d{10}$/.test(accountNumber)) {
      throw new Error("Invalid bank or account number");
    }
    return {
      bankCode,
      accountNumber,
      accountName: "EFIKPAY SANDBOX CUSTOMER"
    };
  },

  async provisionVirtualAccount(params: {
    userId: string;
    firstName: string;
    middleName?: string;
    lastName: string;
    email: string;
    phone: string;
    bvn?: string;
    dob?: string; // mm/dd/yyyy
    gender?: "1" | "2";
    address?: string;
    accountType?: "PERSONAL" | "MERCHANT";
    businessName?: string;
  }) {
    assertPaymentPartnerAvailable();

    if (isSquadConfigured()) {
      if (!params.bvn || !/^\d{11}$/.test(params.bvn)) {
        throw new Error("A valid 11-digit BVN is required to open a real virtual bank account");
      }

      const customerIdentifier = `EFK-${params.userId.replace(/-/g, "").slice(0, 16).toUpperCase()}`;

      if (params.accountType === "MERCHANT" && params.businessName?.trim()) {
        return createSquadBusinessAccount({
          customer_identifier: customerIdentifier,
          business_name: params.businessName.trim(),
          mobile_num: params.phone,
          bvn: params.bvn
        });
      }

      if (!params.dob || !/^\d{2}\/\d{2}\/\d{4}$/.test(params.dob)) {
        throw new Error("Date of birth must be in MM/DD/YYYY format");
      }
      if (params.gender !== "1" && params.gender !== "2") {
        throw new Error("Gender must be selected (1 = Male, 2 = Female)");
      }
      if (!params.address || params.address.trim().length < 5) {
        throw new Error("Residential address matching BVN is required");
      }

      return createSquadAccount({
        customer_identifier: customerIdentifier,
        first_name: params.firstName.trim(),
        middle_name: (params.middleName || params.firstName).trim(),
        last_name: params.lastName.trim(),
        mobile_num: params.phone,
        email: params.email.trim(),
        bvn: params.bvn,
        dob: params.dob,
        gender: params.gender,
        address: params.address.trim()
      });
    }

    return {
      partnerName: "EFIKPAY Sandbox Bank",
      bankCode: "999",
      accountNumber: `20${crypto.randomInt(10000000, 99999999)}`,
      accountName: `${params.firstName} ${params.lastName}`,
      partnerRef: `VA-${crypto.randomBytes(6).toString("hex").toUpperCase()}`
    };
  },

  async initiateBankTransfer(params: {
    reference: string;
    bankCode: string;
    accountNumber: string;
    accountName: string;
    amountKobo: bigint;
    narration?: string;
  }): Promise<PartnerTransferResult> {
    assertPaymentPartnerAvailable();
    if (isSquadConfigured()) {
      return initiateSquadTransfer(params);
    }
    return {
      status: "SUCCESS",
      partnerRef: `TRF-${params.reference}`,
      message: "Sandbox transfer completed"
    };
  },

  async requeryBankTransfer(partnerRef: string): Promise<PartnerTransferResult> {
    assertPaymentPartnerAvailable();
    if (isSquadConfigured()) {
      return requerySquadTransfer(partnerRef);
    }
    return {
      status: "SUCCESS",
      partnerRef,
      message: "Sandbox transfer confirmed"
    };
  },

  async getDataBundles(network: string): Promise<SquadDataBundle[]> {
    assertPaymentPartnerAvailable();
    if (isSquadConfigured()) {
      return getSquadDataBundles(network);
    }
    const net = network.toUpperCase().replace(/\s+DATA$/i, "").trim();
    return [
      { planName: `${net} 500MB`, bundleValue: "500MB", bundleValidity: "Daily", bundleDescription: "Sandbox Daily", bundlePriceNaira: 200, planCode: "SBX_500", network: net },
      { planName: `${net} 1.5GB`, bundleValue: "1.5GB", bundleValidity: "30 Days", bundleDescription: "Sandbox Monthly", bundlePriceNaira: 1000, planCode: "SBX_1500", network: net },
      { planName: `${net} 5GB`, bundleValue: "5GB", bundleValidity: "30 Days", bundleDescription: "Sandbox Monthly", bundlePriceNaira: 2500, planCode: "SBX_5000", network: net }
    ];
  },

  async getBillProducts(service: "CABLE" | "ELECTRICITY", provider: string): Promise<SquadBillProduct[]> {
    assertPaymentPartnerAvailable();
    if (isSquadConfigured()) {
      return getSquadBillProducts(service, provider);
    }
    if (service === "CABLE") {
      return [
        { code: `${provider}_BASIC`, name: `${provider} Basic (Sandbox)`, koboAmount: 350000, currency: "NGN" },
        { code: `${provider}_COMPACT`, name: `${provider} Compact (Sandbox)`, koboAmount: 1570000, currency: "NGN" },
        { code: `${provider}_PREMIUM`, name: `${provider} Premium (Sandbox)`, koboAmount: 4450000, currency: "NGN" }
      ];
    }
    return [];
  },

  async lookupBillCustomer(params: {
    service: "CABLE" | "ELECTRICITY" | "BETTING";
    provider: string;
    customerIdentifier: string;
    meterType?: "prepaid" | "postpaid";
  }): Promise<SquadUtilityLookupResult> {
    assertPaymentPartnerAvailable();
    if (isSquadConfigured()) {
      return lookupSquadUtility(params);
    }
    return {
      service: params.service,
      provider: params.provider.toUpperCase(),
      customerIdentifier: params.customerIdentifier,
      validationToken: `SBX-${params.provider.toUpperCase()}-${Date.now()}`,
      customerName: `SANDBOX ${params.service} CUSTOMER`,
      minimumVendNaira: params.service === "BETTING" ? 100 : 500,
      maximumVendNaira: params.service === "BETTING" ? 1000000 : undefined,
      meterType: params.service === "ELECTRICITY" ? params.meterType || "prepaid" : undefined,
      address: params.service === "ELECTRICITY" ? "12 Sandbox Avenue, Calabar" : undefined,
      outstandingDebtNaira: 0
    };
  },

  async payBill(params: {
    reference: string;
    category: BillCategory;
    provider: string;
    customerId: string;
    amountKobo: bigint;
    planCode?: string;
    validationToken?: string;
    productCode?: string;
    customerPhone: string;
    customerEmail: string;
  }): Promise<SquadBillVendOutcome> {
    assertPaymentPartnerAvailable();

    if (isSquadConfigured()) {
      const amountNaira = Number(params.amountKobo) / 100;

      if (params.category === "AIRTIME") {
        return vendSquadAirtime({
          phoneNumber: params.customerId,
          amountNaira,
          reference: params.reference
        });
      }

      if (params.category === "DATA") {
        if (!params.planCode) {
          throw new Error("Please select a data bundle plan");
        }
        return vendSquadData({
          phoneNumber: params.customerId,
          planCode: params.planCode,
          amountNaira,
          reference: params.reference
        });
      }

      if (!params.validationToken) {
        throw new Error(`Please verify your ${params.category.toLowerCase()} account before paying`);
      }

      return vendSquadUtility({
        validationToken: params.validationToken,
        service: params.category,
        amountKobo: params.amountKobo,
        productCode: params.productCode,
        customerPhone: params.customerPhone,
        customerEmail: params.customerEmail,
        reference: params.reference
      });
    }

    const token =
      params.category === "ELECTRICITY"
        ? "1234-5678-9012-3456-7890"
        : undefined;
    return {
      status: "SUCCESS",
      partnerRef: `BILL-${params.reference}`,
      merchantReference: params.reference,
      token,
      totalUnits: params.category === "ELECTRICITY" ? "15.4" : undefined,
      receiptNumber: params.category === "ELECTRICITY" ? `RCP-${Date.now()}` : undefined,
      message: "Sandbox bill payment successful",
      metadata: {
        service: params.category,
        provider: params.provider,
        token: token || null,
        totalUnits: params.category === "ELECTRICITY" ? "15.4" : null
      }
    };
  },

  async checkBillStatus(merchantReference: string, isAirtimeOrData: boolean): Promise<SquadBillVendOutcome> {
    assertPaymentPartnerAvailable();
    if (isSquadConfigured()) {
      return getSquadVendingStatus(merchantReference, isAirtimeOrData);
    }
    return {
      status: "SUCCESS",
      partnerRef: merchantReference,
      merchantReference,
      message: "Sandbox bill confirmed"
    };
  }
};
