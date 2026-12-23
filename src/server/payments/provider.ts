export const paymentStatuses = ["paid", "failed"] as const;
export const refundStatuses = ["refunded", "refund_failed"] as const;
export const noticeStatuses = [...paymentStatuses, ...refundStatuses] as const;

export type PaymentStatus = (typeof paymentStatuses)[number];
export type RefundResult = (typeof refundStatuses)[number];

export type Notice = {
  noticeId: string;
  purchaseId: string;
  status: PaymentStatus | RefundResult;
};

export interface PaymentProvider {
  startPurchase(input: {
    purchaseId: string;
    amountInCentimos: number;
    currency: "PEN";
    returnUrl: string;
  }): Promise<{ checkoutUrl: string; providerReference: string }>;

  confirmNotice(request: Request): Promise<Notice>;

  refund(input: {
    purchaseId: string;
    providerReference: string;
  }): Promise<void>;
}

export class RefundRefusedError extends Error {
  constructor(reason: string) {
    super(reason);
    this.name = "RefundRefusedError";
  }
}

export class InvalidNoticeError extends Error {
  constructor(reason: string) {
    super(reason);
    this.name = "InvalidNoticeError";
  }
}
