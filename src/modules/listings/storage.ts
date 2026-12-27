import {
  parseText,
  readText,
  removeStored,
  store,
  type Stored,
  type StoredText,
} from "@/lib/browser-storage";
import { forgetStoredVisits } from "@/modules/visits/storage";
import {
  saleListingSchema,
  saleListingsSchema,
  type SaleListing,
} from "./sale-listing";
import {
  listingSchema,
  listingsSchema,
  type Listing,
  type SavedListing,
} from "./schema";

const storageKey = "encaja:listings:v1";
const saleStorageKey = "encaja:sale-listings:v1";

export function readStoredListings(): StoredText {
  return readText(storageKey);
}

export function parseStoredListings(text: StoredText): Stored<Listing[]> {
  return parseText(text, listingsSchema);
}

export function listingsIn(stored: Stored<Listing[]>): Listing[] {
  return stored.status === "saved" ? stored.value : [];
}

export function numberedListings(
  stored: Stored<Listing[]>,
): Stored<SavedListing[]> {
  if (stored.status !== "saved") return stored;
  const value = stored.value.map((listing, position) => ({
    ...listing,
    id: String(position),
  }));
  return { status: "saved", value };
}

export function storeListing(listing: Listing): Listing[] | undefined {
  const stored = parseStoredListings(readStoredListings());
  if (stored.status !== "saved") forgetStoredVisits();
  const listings = [...listingsIn(stored), listing];
  return store(storageKey, listings) ? listings : undefined;
}

export function replaceStoredListingIfUnchanged(
  position: number,
  before: Listing,
  after: Listing,
): "saved" | "changed" | "browser_blocked" {
  const listings = listingsIn(parseStoredListings(readStoredListings()));
  const expected = JSON.stringify(listingSchema.parse(before));
  if (JSON.stringify(listings[position]) !== expected) return "changed";
  const replaced = listings.with(position, after);
  return store(storageKey, replaced) ? "saved" : "browser_blocked";
}

export function forgetStoredListings(): void {
  removeStored(storageKey);
  forgetStoredVisits();
}

export function readStoredSaleListings(): StoredText {
  return readText(saleStorageKey);
}

export function parseStoredSaleListings(
  text: StoredText,
): Stored<SaleListing[]> {
  return parseText(text, saleListingsSchema);
}

export function saleListingsIn(stored: Stored<SaleListing[]>): SaleListing[] {
  return stored.status === "saved" ? stored.value : [];
}

export function storeSaleListing(
  listing: SaleListing,
): SaleListing[] | undefined {
  const listings = [
    ...saleListingsIn(parseStoredSaleListings(readStoredSaleListings())),
    listing,
  ];
  return store(saleStorageKey, listings) ? listings : undefined;
}

export function replaceStoredSaleListingIfUnchanged(
  position: number,
  before: SaleListing,
  after: SaleListing,
): "saved" | "changed" | "browser_blocked" {
  const listings = saleListingsIn(
    parseStoredSaleListings(readStoredSaleListings()),
  );
  const expected = JSON.stringify(saleListingSchema.parse(before));
  if (JSON.stringify(listings[position]) !== expected) return "changed";
  const replaced = listings.with(position, after);
  return store(saleStorageKey, replaced) ? "saved" : "browser_blocked";
}

export function forgetStoredSaleListings(): void {
  removeStored(saleStorageKey);
}
