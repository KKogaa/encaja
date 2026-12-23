import {
  parseText,
  readText,
  removeStored,
  store,
  type StoredText,
} from "@/lib/browser-storage";
import { needsSchema, type Needs } from "./schema";

const storageKey = "encaja:needs:v1";

export type StoredNeeds =
  | { status: "empty" }
  | { status: "unreadable" }
  | { status: "saved"; needs: Needs };

export function readStoredText(): StoredText {
  return readText(storageKey);
}

export function parseStoredNeeds(text: StoredText): StoredNeeds {
  const stored = parseText(text, needsSchema);
  return stored.status === "saved"
    ? { status: "saved", needs: stored.value }
    : stored;
}

export function forgetStoredNeeds(): void {
  removeStored(storageKey);
}

export function storeNeeds(needs: Needs): boolean {
  return store(storageKey, needs);
}
