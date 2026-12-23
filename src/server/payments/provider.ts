export const noticeStatuses = ["paid", "failed"] as const;

export type Notice = {
  noticeId: string;
  purchaseId: string;
  status: (typeof noticeStatuses)[number];
};

export interface PaymentProvider {
  startPurchase(input: {
    purchaseId: string;
    amountInCentimos: number;
    currency: "PEN";
    returnUrl: string;
  }): Promise<{ checkoutUrl: string; providerReference: string }>;

  confirmNotice(request: Request): Promise<Notice>;
}

export class InvalidNoticeError extends Error {
  constructor(reason: string) {
    super(reason);
    this.name = "InvalidNoticeError";
  }
}
