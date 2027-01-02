import { createHash } from "node:crypto";
import type { Near, SearchNeeds } from "@/modules/needs/schema";

function keyOfNear({ place, maxMeters, priority }: Near) {
  return { place, maxMeters, priority };
}

export function requestFor({ districts, near, ...needs }: SearchNeeds): string {
  return createHash("sha256")
    .update(
      JSON.stringify({
        ...needs,
        ...(near && { near: keyOfNear(near) }),
        ...(districts && {
          districts: { ...districts, slugs: districts.slugs.toSorted() },
        }),
      }),
    )
    .digest("hex");
}
