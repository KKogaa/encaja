import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import {
  InvalidNoticeError,
  noticeStatuses,
  type Notice,
  type PaymentProvider,
} from "./provider";

const signatureHeader = "x-fake-signature";

const noticeSchema = z.strictObject({
  noticeId: z.string().min(1).max(100),
  purchaseId: z.string().min(1).max(100),
  status: z.enum(noticeStatuses),
});

function sign(secret: string, body: string): Buffer {
  return createHmac("sha256", secret).update(body).digest();
}

function isSigned(secret: string, body: string, signature: string): boolean {
  const expected = sign(secret, body);
  const received = Buffer.from(signature, "hex");
  return (
    received.length === expected.length && timingSafeEqual(received, expected)
  );
}

function parseJson(body: string): unknown {
  try {
    return JSON.parse(body);
  } catch (cause) {
    throw new InvalidNoticeError(`Not JSON: ${String(cause)}`);
  }
}

export function fakeProvider(secret: string): PaymentProvider {
  return {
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
