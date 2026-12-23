import { factKeySchema, type Facts, type Listing } from "./schema";

const nothingStated: Facts = {
  rent: null,
  maintenance: null,
  areaM2: null,
  bedrooms: null,
  district: null,
};

/** Replaces the facts and records which ones the renter changed. */
export function correctFacts(listing: Listing, facts: Facts): Listing {
  const providedByRenter = factKeySchema.options.filter(
    (key) =>
      listing.providedByRenter.includes(key) ||
      JSON.stringify(listing.facts[key]) !== JSON.stringify(facts[key]),
  );
  return { ...listing, facts, providedByRenter };
}

export function typedListing(facts: Facts): Listing {
  return correctFacts(
    {
      facts: nothingStated,
      providedByRenter: [],
      source: { kind: "manual", permission: "none", url: null },
    },
    facts,
  );
}
