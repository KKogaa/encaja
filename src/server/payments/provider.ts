export const paymentStatuses = ["paid", "failed"] as const;
export const refundStatuses = ["refunded", "refund_failed"] as const;
export const noticeStatuses = [
  ...paymentStatuses,
  ...refundStatuses,
  "partially_refunded",
  "charged_back",
  "reimbursed",
] as const;

export type PaymentStatus = (typeof paymentStatuses)[number];
export type RefundResult = (typeof refundStatuses)[number];
export type NoticeStatus = (typeof noticeStatuses)[number];

export type PaymentMethod = "yape" | "card";

export type PaymentSite = "Mercado Pago";

export type Payment = {
  method?: PaymentMethod;
  providerReference: string;
  totalInCentimos: number;
  paidInCentimos: number;
  currency: string;
};

type NoticeBase = { noticeId: string; purchaseId: string };

export type Notice =
  | (NoticeBase & { status: "paid"; payment: Payment })
  | (NoticeBase & { status: Exclude<NoticeStatus, "paid"> });

export interface PaymentProvider {
  readonly needsPayerEmail: boolean;
  readonly site?: PaymentSite;

  startPurchase(input: {
    purchaseId: string;
    amountInCentimos: number;
    currency: "PEN";
    returnUrl: string;
    payerEmail?: string;
  }): Promise<{ checkoutUrl: string; providerReference: string }>;

  confirmNotice(request: Request): Promise<Notice | undefined>;

  refund(input: {
    purchaseId: string;
    providerReference: string;
    attempt: number;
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
