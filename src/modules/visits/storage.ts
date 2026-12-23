import {
  parseText,
  readText,
  removeStored,
  store,
  type StoredText,
} from "@/lib/browser-storage";
import { visitsSchema, type Visit, type Visits } from "./schema";

const storageKey = "encaja:visits:v1";

export function readStoredVisits(): StoredText {
  return readText(storageKey);
}

export function visitsIn(text: StoredText): Visits {
  const stored = parseText(text, visitsSchema);
  return stored.status === "saved" ? stored.value : {};
}

export function storeVisit(listingId: string, visit: Visit): boolean {
  const visits = visitsIn(readStoredVisits());
  return store(storageKey, { ...visits, [listingId]: visit });
}

export function forgetStoredVisits(): void {
  removeStored(storageKey);
}
