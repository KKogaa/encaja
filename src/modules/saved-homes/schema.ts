import { z } from "zod";
import { districtFinder } from "@/modules/districts/find-district";
import type { District } from "@/modules/districts/schema";
import { isRoom } from "@/modules/listings/home-kind";
import type { Facts } from "@/modules/listings/schema";
import { currencySchema } from "@/modules/needs/schema";
import type { SharedHome } from "@/modules/shortlist/schema";
import {
  extractoProjectsSourceId,
  extractoSalesSourceId,
  sourceIdPattern,
} from "@/modules/shared-listings/schema";
import { savedHomesConfig } from "./config";

export const savedHomeKindSchema = z.enum(["home", "room"]);
export type SavedHomeKind = z.infer<typeof savedHomeKindSchema>;

export function isValidSavedHomeId(id: string): boolean {
  const slash = id.indexOf("/");
  if (slash <= 0 || slash === id.length - 1) return false;
  const sourceId = id.slice(0, slash);
  const code = id.slice(slash + 1);
  if (!sourceIdPattern.test(sourceId)) return false;
  if (
    sourceId === extractoSalesSourceId ||
    sourceId === extractoProjectsSourceId
  )
    return false;
  return code.length > 0 && !/\s/.test(code) && !code.includes("/");
}

export const savedHomeIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(savedHomesConfig.maxIdLength)
  .refine(isValidSavedHomeId, "Invalid shared home id");

export const saveHomeInputSchema = z.object({
  id: savedHomeIdSchema,
});

export const undoRemoveInputSchema = z.object({
  id: savedHomeIdSchema,
  kind: savedHomeKindSchema,
  district: z.string().trim().min(1).max(80).nullable(),
  savedAt: z.iso.datetime(),
});

export type UndoRemoveInput = z.infer<typeof undoRemoveInputSchema>;

export const browserHomesInputSchema = z
  .array(undoRemoveInputSchema)
  .max(savedHomesConfig.maxSaved);

export const browserHomesSchema = z
  .array(
    undoRemoveInputSchema.extend({
      price: z
        .object({ amount: z.number(), currency: currencySchema.nullable() })
        .nullable(),
    }),
  )
  .max(savedHomesConfig.maxSaved);

export type BrowserHome = z.infer<typeof browserHomesSchema>[number];

export type HomeFacts = Pick<Facts, "homeKind" | "district" | "rent">;

export type SaveHomeResult = "saved" | "full" | "gone" | "not_loaded";
export type RemoveHomeResult = "removed";
export type UndoRemoveResult = "saved" | "full";
export type MoveHomesResult = { handledIds: string[] };

export type SavedHomeRow = {
  homeId: string;
  kind: string;
  district: string | null;
  savedAt: Date;
};

export type SavedHomeView =
  | {
      status: "live";
      id: string;
      storedIds: string[];
      savedAt: string;
      kind: SavedHomeKind;
      districtSlug: string | null;
      home: SharedHome;
    }
  | {
      status: "gone" | "not_loaded";
      id: string;
      storedIds: string[];
      savedAt: string;
      kind: SavedHomeKind;
      districtSlug: string | null;
      districtName: string | null;
    };

export function kindOfFacts(facts: Pick<Facts, "homeKind">): SavedHomeKind {
  return isRoom(facts.homeKind) ? "room" : "home";
}

export function normalizeKind(value: string): SavedHomeKind {
  return value === "room" ? "room" : "home";
}

export function slugForDistrict(
  name: string | null,
  districts: District[],
): string | null {
  if (!name) return null;
  return districtFinder(districts)(name)?.slug ?? null;
}

export function districtNameBySlug(
  slug: string | null,
  districts: District[],
): string | null {
  if (!slug) return null;
  return districts.find((district) => district.slug === slug)?.name ?? null;
}
