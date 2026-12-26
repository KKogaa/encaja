import { factKeySchema, type Facts, type Listing } from "./schema";

export const nothingStated: Facts = {
  rent: null,
  maintenance: null,
  areaM2: null,
  bedrooms: null,
  district: null,
  balcony: null,
  parking: null,
  petsAllowed: null,
  furnished: null,
  fridge: null,
  washingMachine: null,
  homeKind: null,
  bathroom: null,
  billsIncluded: null,
  minimumStayMonths: null,
  maxOccupants: null,
  currentHousemates: null,
  tenantPreference: null,
};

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
