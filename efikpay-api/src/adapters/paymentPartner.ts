import crypto from "crypto";

export interface PartnerTransferResult {
  status: "PENDING" | "SUCCESS" | "FAILED";
  partnerRef: string;
}

export const paymentPartner = {
  async getSupportedBanks() {
    return [
      { code: "999", name: "EFIKPAY Sandbox Bank" },
      { code: "058", name: "Guaranty Trust Bank" },
      { code: "044", name: "Access Bank" }
    ];
  },

  async resolveAccountName(bankCode: string, accountNumber: string) {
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
    lastName: string;
    email: string;
  }) {
    return {
      partnerName: "EFIKPAY Sandbox",
      bankCode: "999",
      accountNumber: `20${crypto.randomBytes(5).toString("hex").slice(0, 8).toUpperCase()}`,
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
    return {
      status: "SUCCESS",
      partnerRef: `TRF-${params.reference}`
    };
  },

  async payBill(params: {
    reference: string;
    category: "AIRTIME" | "DATA" | "ELECTRICITY" | "CABLE";
    provider: string;
    customerId: string;
    amountKobo: bigint;
  }): Promise<PartnerTransferResult> {
    return {
      status: "SUCCESS",
      partnerRef: `BILL-${params.reference}`
    };
  }
};
