import {
  parseText,
  readText,
  removeStored,
  store,
  type Stored,
  type StoredText,
} from "@/lib/browser-storage";
import { savedHomesConfig } from "./config";
import { browserHomesSchema, type BrowserHome } from "./schema";

const storageKey = "encaja:saved-homes:v1";

type BrowserSaveResult = "saved" | "full" | "blocked";

export function readBrowserHomesText(): StoredText {
  return readText(storageKey);
}

export function browserHomesIn(text: StoredText): Stored<BrowserHome[]> {
  return parseText(text, browserHomesSchema);
}

export function subscribeToBrowserHomes(listener: () => void): () => void {
  window.addEventListener("storage", listener);
  return () => window.removeEventListener("storage", listener);
}

function storeHomes(homes: BrowserHome[]): boolean {
  const isStored = store(storageKey, homes);
  if (isStored)
    window.dispatchEvent(new StorageEvent("storage", { key: storageKey }));
  return isStored;
}

export function saveInBrowser(home: BrowserHome): BrowserSaveResult {
  const stored = browserHomesIn(readBrowserHomesText());
  if (stored.status === "unreadable") return "blocked";
  const homes = stored.status === "saved" ? stored.value : [];
  if (homes.some(({ id }) => id === home.id)) return "saved";
  if (homes.length >= savedHomesConfig.maxSaved) return "full";
  return storeHomes([home, ...homes]) ? "saved" : "blocked";
}

export function removeFromBrowser(ids: string[]): boolean {
  const stored = browserHomesIn(readBrowserHomesText());
  if (stored.status === "unreadable") return false;
  if (stored.status === "empty") return true;
  const kept = stored.value.filter(({ id }) => !ids.includes(id));
  return kept.length === stored.value.length || storeHomes(kept);
}

export function forgetBrowserHomes(): void {
  removeStored(storageKey);
}
