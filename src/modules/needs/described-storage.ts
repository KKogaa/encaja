import { parseText } from "@/lib/browser-storage";
import { z } from "zod";
import { needsSchema } from "./schema";

const storageKey = "encaja:described:v1";

const describedSchema = z.object({
  text: z.string().min(1),
  reading: z
    .object({
      status: z.literal("read"),
      draft: needsSchema.partial(),
      uncovered: z.array(z.string()),
      ignored: z.array(z.string()),
    })
    .optional(),
});

export type Described = z.infer<typeof describedSchema>;

export function readDescribed(): Described | undefined {
  try {
    const stored = parseText(
      window.sessionStorage.getItem(storageKey),
      describedSchema,
    );
    return stored.status === "saved" ? stored.value : undefined;
  } catch (error) {
    console.warn("The description cannot be read back", error);
    return undefined;
  }
}

export function forgetDescribed(): void {
  try {
    window.sessionStorage.removeItem(storageKey);
  } catch (error) {
    console.warn("The description cannot be removed", error);
  }
}

export function storeDescribed(described: Described): void {
  if (!described.text.trim()) return forgetDescribed();
  try {
    window.sessionStorage.setItem(storageKey, JSON.stringify(described));
  } catch (error) {
    console.warn("The description cannot be kept", error);
  }
}
