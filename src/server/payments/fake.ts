import "server-only";
import { z } from "zod";
import {
  InvalidNoticeError,
  noticeStatuses,
  type Notice,
  type PaymentProvider,
} from "./provider";
import { isSigned, sign } from "./signature";

const signatureHeader = "x-fake-signature";

const anyNotice = z.strictObject({
  noticeId: z.string().min(1).max(100),
  purchaseId: z.string().min(1).max(100),
});

const noticeSchema = z.discriminatedUnion("status", [
  anyNotice.extend({
    status: z.literal("paid"),
    payment: z.strictObject({
      providerReference: z.string().min(1),
      totalInCentimos: z.int(),
      paidInCentimos: z.int(),
      currency: z.string(),
      method: z.enum(["yape", "card"]).optional(),
    }),
  }),
  anyNotice.extend({ status: z.enum(noticeStatuses).exclude(["paid"]) }),
]);

function parseJson(body: string): unknown {
  try {
    return JSON.parse(body);
  } catch (cause) {
    throw new InvalidNoticeError(`Not JSON: ${String(cause)}`);
  }
}

export function fakeProvider(secret: string): PaymentProvider {
  return {
    needsPayerEmail: false,

    async startPurchase({ purchaseId, returnUrl }) {
      const checkout = new URL("/pago-de-prueba", returnUrl);
      checkout.searchParams.set("compra", purchaseId);
      return {
        checkoutUrl: checkout.href,
        providerReference: `fake_${purchaseId}`,
      };
    },

    async confirmNotice(request) {
      const body = await request.text();
      const signature = request.headers.get(signatureHeader) ?? "";
      if (!isSigned(secret, body, signature))
        throw new InvalidNoticeError("Wrong signature");
      const notice = noticeSchema.safeParse(parseJson(body));
      if (!notice.success) throw new InvalidNoticeError("Unknown content");
      return notice.data;
    },

    async refund() {},
  };
}

export function fakeNotice(secret: string, notice: Notice): Request {
  const body = JSON.stringify(notice);
  return new Request("http://localhost/api/payments/notices", {
    method: "POST",
    headers: { [signatureHeader]: sign(secret, body).toString("hex") },
    body,
  });
}
