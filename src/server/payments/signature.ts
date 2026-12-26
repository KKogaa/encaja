import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

export function sign(secret: string, text: string): Buffer {
  return createHmac("sha256", secret).update(text).digest();
}

export function isSigned(
  secret: string,
  text: string,
  signature: string,
): boolean {
  const expected = sign(secret, text);
  const received = Buffer.from(signature, "hex");
  return (
    received.length === expected.length && timingSafeEqual(received, expected)
  );
}
