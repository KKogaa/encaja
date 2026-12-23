import {
  parseText,
  readText,
  removeStored,
  store,
  type Stored,
  type StoredText,
} from "@/lib/browser-storage";
import { listingSchema, listingsSchema, type Listing } from "./schema";

const storageKey = "encaja:listings:v1";

export function readStoredListings(): StoredText {
  return readText(storageKey);
}

export function parseStoredListings(text: StoredText): Stored<Listing[]> {
  return parseText(text, listingsSchema);
}

export function listingsIn(stored: Stored<Listing[]>): Listing[] {
  return stored.status === "saved" ? stored.value : [];
}

export function storeListing(listing: Listing): Listing[] | undefined {
  const stored = parseStoredListings(readStoredListings());
  const listings = [...listingsIn(stored), listing];
  return store(storageKey, listings) ? listings : undefined;
}

/** Fails when another tab has changed or moved the listing in the meantime. */
export function replaceStoredListing(
  position: number,
  before: Listing,
  after: Listing,
): Listing[] | undefined {
  const listings = listingsIn(parseStoredListings(readStoredListings()));
  const expected = JSON.stringify(listingSchema.parse(before));
  if (JSON.stringify(listings[position]) !== expected) return;
  const replaced = listings.with(position, after);
  return store(storageKey, replaced) ? replaced : undefined;
}

export function forgetStoredListings(): void {
  removeStored(storageKey);
}
