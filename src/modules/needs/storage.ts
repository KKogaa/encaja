import { needsSchema, type Needs } from "./schema";

const storageKey = "encaja:needs:v1";

export type StoredNeeds =
  | { status: "empty" }
  | { status: "unreadable" }
  | { status: "saved"; needs: Needs };

const storageBlocked = Symbol("storageBlocked");

export type StoredText = string | null | typeof storageBlocked;

export function readStoredText(): StoredText {
  try {
    return window.localStorage.getItem(storageKey);
  } catch (error) {
    console.warn("Saved needs cannot be read", error);
    return storageBlocked;
  }
}

export function parseStoredNeeds(stored: StoredText): StoredNeeds {
  if (stored === null) return { status: "empty" };
  if (stored === storageBlocked) return { status: "unreadable" };
  try {
    const parsed = needsSchema.safeParse(JSON.parse(stored));
    return parsed.success
      ? { status: "saved", needs: parsed.data }
      : { status: "unreadable" };
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return { status: "unreadable" };
  }
}

export function forgetStoredNeeds(): void {
  try {
    window.localStorage.removeItem(storageKey);
  } catch (error) {
    console.warn("Saved needs cannot be removed", error);
  }
}

export function storeNeeds(needs: Needs): boolean {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(needs));
    return true;
  } catch (error) {
    console.warn("Needs cannot be saved", error);
    return false;
  }
}
