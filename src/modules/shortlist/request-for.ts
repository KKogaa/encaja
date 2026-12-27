import { createHash } from "node:crypto";
import type { SearchNeeds } from "@/modules/needs/schema";

export function requestFor({ districts, ...needs }: SearchNeeds): string {
  const slugs = districts.slugs.toSorted();
  return createHash("sha256")
    .update(JSON.stringify({ ...needs, districts: { ...districts, slugs } }))
    .digest("hex");
}
