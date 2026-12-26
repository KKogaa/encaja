import {
  extractoSourceId,
  type SharedListing,
} from "@/modules/shared-listings/schema";
import type { SharedHome } from "./schema";

export function sharedHome({
  sourceId,
  code,
  facts,
  url,
  source,
  lastSeenAt,
}: SharedListing): SharedHome {
  return {
    id: `${sourceId}/${code}`,
    facts,
    source: { url },
    sharedBy: source.name,
    ...(lastSeenAt && { lastSeenAt }),
  };
}

export function isExtractoHome(id: string): boolean {
  return id.startsWith(`${extractoSourceId}/`);
}
