import "server-only";
import { createHash } from "node:crypto";

export function accountMark(ownerId: string): string {
  return createHash("sha256").update(ownerId).digest("hex");
}
