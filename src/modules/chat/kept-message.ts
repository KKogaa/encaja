import { keyFor } from "@/lib/browser-storage";

const storageKey = "encaja:adjustment:v1";

export function readKeptMessage(account?: string): string {
  try {
    return window.sessionStorage.getItem(keyFor(storageKey, account)) ?? "";
  } catch (error) {
    console.warn("The follow-up cannot be read back", error);
    return "";
  }
}

export function forgetKeptMessage(account?: string): void {
  try {
    window.sessionStorage.removeItem(keyFor(storageKey, account));
  } catch (error) {
    console.warn("The follow-up cannot be removed", error);
  }
}

export function keepMessage(text: string, account?: string): void {
  if (!text.trim()) return forgetKeptMessage(account);
  try {
    window.sessionStorage.setItem(keyFor(storageKey, account), text);
  } catch (error) {
    console.warn("The follow-up cannot be kept", error);
  }
}
