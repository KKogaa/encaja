// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeDb } from "../../../tests/fake-db";
import { nothingStated } from "./correct-facts";
import {
  correctOwnListing,
  correctOwnSaleListing,
  getOwnListings,
  getOwnSaleListings,
  mergeOwnListing,
  saveSaleListings,
} from "./data";
import { typedSaleListing, nothingStatedForSale } from "./sale-listing";
import type { Listing } from "./schema";

const fake = fakeDb();
vi.mock("@/server/db", () => ({ getDb: () => fake.db }));

const olderFacts = {
  rent: { amount: 2500, currency: "PEN" as const },
  maintenance: null,
  areaM2: 70,
  bedrooms: 2,
  district: "Lince",
};
const facts = { ...nothingStated, ...olderFacts };
const source: Listing["source"] = {
  kind: "pasted",
  permission: "none",
  url: null,
};
let id: string;

beforeEach(() => {
  fake.reset();
  id = fake.insert("listing", {
    ownerId: "owner",
    facts: olderFacts,
    providedByRenter: [],
    source: "pasted",
    permission: "none",
    sourceUrl: null,
  }).id as string;
});

describe("an account listing saved before features were read", () => {
  it("reads its features as not stated", async () => {
    expect(await getOwnListings("owner")).toMatchObject([{ id, facts }]);
  });

  it("can be corrected", async () => {
    const corrected = { ...facts, petsAllowed: false };

    expect(
      await correctOwnListing("owner", { id, before: facts, facts: corrected }),
    ).toBe("saved");
    expect(await getOwnListings("owner")).toMatchObject([
      { facts: corrected, providedByRenter: ["petsAllowed"] },
    ]);
  });

  it("can be merged", async () => {
    const before = { facts, providedByRenter: [], source };
    const added = { ...before, facts: { ...facts, parking: true } };

    expect(await mergeOwnListing("owner", { id, before, added })).toBe("saved");
    expect(await getOwnListings("owner")).toMatchObject([
      { facts: { ...facts, parking: true } },
    ]);
  });

  it("is not corrected when it changed elsewhere or is someone else's", async () => {
    const before = { ...facts, areaM2: 60 };
    const correction = { id, before, facts };

    expect(await correctOwnListing("owner", correction)).toBe("changed");
    expect(await correctOwnListing("other", correction)).toBe("missing");
  });
});

describe("an account listing saved before equipment facts were read", () => {
  const withoutEquipment = Object.fromEntries(
    Object.entries(facts).filter(
      ([key]) => key !== "fridge" && key !== "washingMachine",
    ),
  );

  beforeEach(() => {
    fake.reset();
    id = fake.insert("listing", {
      ownerId: "owner",
      facts: withoutEquipment,
      providedByRenter: [],
      source: "pasted",
      permission: "none",
      sourceUrl: null,
    }).id as string;
  });

  it("reads equipment facts as not stated", async () => {
    expect(await getOwnListings("owner")).toMatchObject([{ id, facts }]);
  });

  it("can be corrected", async () => {
    const corrected = { ...facts, balcony: true };

    expect(
      await correctOwnListing("owner", { id, before: facts, facts: corrected }),
    ).toBe("saved");
    expect(await getOwnListings("owner")).toMatchObject([
      { facts: corrected, providedByRenter: ["balcony"] },
    ]);
  });

  it("can be merged", async () => {
    const before = { facts, providedByRenter: [], source };
    const added = { ...before, facts: { ...facts, parking: true } };

    expect(await mergeOwnListing("owner", { id, before, added })).toBe("saved");
    expect(await getOwnListings("owner")).toMatchObject([
      { facts: { ...facts, parking: true } },
    ]);
  });
});

describe("an account's homes for sale", () => {
  const sale = typedSaleListing({
    ...nothingStatedForSale,
    salePrice: { amount: 142000, currency: "USD" },
    district: "Lince",
  });
  const cheaper = {
    ...sale.facts,
    salePrice: { amount: 139000, currency: "USD" as const },
  };

  it("are saved for their owner only, apart from rentals", async () => {
    await saveSaleListings("seller", [sale]);

    expect(await getOwnSaleListings("seller")).toMatchObject([sale]);
    expect(await getOwnSaleListings("owner")).toEqual([]);
    expect(await getOwnListings("seller")).toEqual([]);
  });

  it("can be corrected by their owner and no one else", async () => {
    await saveSaleListings("seller", [sale]);
    const [saved] = await getOwnSaleListings("seller");
    const correction = { id: saved!.id, before: sale.facts, facts: cheaper };

    expect(await correctOwnSaleListing("other", correction)).toBe("missing");
    expect(await correctOwnSaleListing("seller", correction)).toBe("saved");
    expect(await correctOwnSaleListing("seller", correction)).toBe("changed");
    expect(await getOwnSaleListings("seller")).toMatchObject([
      { facts: cheaper },
    ]);
  });
});
