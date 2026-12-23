import {
  parseText,
  readText,
  removeStored,
  store,
  type Stored,
  type StoredText,
} from "@/lib/browser-storage";
import { listingsSchema, type Listing } from "./schema";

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

export function forgetStoredListings(): void {
  removeStored(storageKey);
}
