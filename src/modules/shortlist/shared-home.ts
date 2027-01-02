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
  address,
  coordinates,
}: SharedListing): SharedHome {
  return {
    id: `${sourceId}/${code}`,
    facts,
    source: { url },
    sharedBy: source.name,
    ...(lastSeenAt && { lastSeenAt }),
    ...(address && { address }),
    ...(coordinates && { coordinates }),
  };
}

const extractoPrefix = `${extractoSourceId}/`;

export function isSharedHome(id: string): boolean {
  return id.includes("/");
}

export function isExtractoHome(id: string): boolean {
  return id.startsWith(extractoPrefix);
}

export function extractoCode(id = ""): string | undefined {
  return isExtractoHome(id) ? id.slice(extractoPrefix.length) : undefined;
}
