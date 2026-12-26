const storageKey = "encaja:adjustment:v1";

export function readKeptMessage(): string {
  try {
    return window.sessionStorage.getItem(storageKey) ?? "";
  } catch (error) {
    console.warn("The follow-up cannot be read back", error);
    return "";
  }
}

export function forgetKeptMessage(): void {
  try {
    window.sessionStorage.removeItem(storageKey);
  } catch (error) {
    console.warn("The follow-up cannot be removed", error);
  }
}

export function keepMessage(text: string): void {
  if (!text.trim()) return forgetKeptMessage();
  try {
    window.sessionStorage.setItem(storageKey, text);
  } catch (error) {
    console.warn("The follow-up cannot be kept", error);
  }
}
