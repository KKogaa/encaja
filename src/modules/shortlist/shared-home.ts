import type { SharedListing } from "@/modules/shared-listings/schema";
import type { SharedHome } from "./schema";

export function sharedHome({
  sourceId,
  code,
  facts,
  url,
  source,
}: SharedListing): SharedHome {
  return {
    id: `${sourceId}/${code}`,
    facts,
    source: { url },
    sharedBy: source.name,
  };
}
