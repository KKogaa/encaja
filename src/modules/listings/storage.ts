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
  listingSchema,
  listingsSchema,
  type Listing,
  type SavedListing,
} from "./schema";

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
