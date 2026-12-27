import type { z } from "zod";

const storageBlocked = Symbol("storageBlocked");

export type StoredText = string | null | typeof storageBlocked;

export type Stored<T> =
  | { status: "empty" }
  | { status: "unreadable" }
  | { status: "saved"; value: T };

export function keyFor(key: string, account: string | undefined): string {
  return account ? `${key}:${account}` : key;
}

export function readText(key: string): StoredText {
  try {
    return window.localStorage.getItem(key);
  } catch (error) {
    console.warn("Saved data cannot be read", key, error);
    return storageBlocked;
  }
}

export function parseText<Schema extends z.ZodType>(
  stored: StoredText,
  schema: Schema,
): Stored<z.infer<Schema>> {
  if (stored === null) return { status: "empty" };
  if (stored === storageBlocked) return { status: "unreadable" };
  try {
    const parsed = schema.safeParse(JSON.parse(stored));
    return parsed.success
      ? { status: "saved", value: parsed.data }
      : { status: "unreadable" };
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return { status: "unreadable" };
  }
}

export function removeStored(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch (error) {
    console.warn("Saved data cannot be removed", key, error);
  }
}

export function store(key: string, value: unknown): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    console.warn("Data cannot be saved", key, error);
    return false;
  }
}
