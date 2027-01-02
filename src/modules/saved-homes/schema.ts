import { z } from "zod";
import { districtFinder } from "@/modules/districts/find-district";
import type { District } from "@/modules/districts/schema";
import { isRoom } from "@/modules/listings/home-kind";
import type { Facts, Money } from "@/modules/listings/schema";
import type { ProjectFacts } from "@/modules/extracto-homes/projects-schema";
import type { SaleFacts } from "@/modules/listings/sale-facts";
import { currencySchema, type Currency } from "@/modules/needs/schema";
import type { ProjectHome } from "@/modules/shortlist/project-matches";
import type { SaleHome } from "@/modules/shortlist/sale-schema";
import type { SharedHome } from "@/modules/shortlist/schema";
import { sourceIdPattern } from "@/modules/shared-listings/schema";
import { savedHomesConfig } from "./config";

export const savedHomeKindSchema = z.enum(["home", "room", "sale", "project"]);
export type SavedHomeKind = z.infer<typeof savedHomeKindSchema>;

export function isValidSavedHomeId(id: string): boolean {
  const slash = id.indexOf("/");
  if (slash <= 0 || slash === id.length - 1) return false;
  const sourceId = id.slice(0, slash);
  const code = id.slice(slash + 1);
  if (!sourceIdPattern.test(sourceId)) return false;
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

export type SavedSummary = {
  kind: SavedHomeKind;
  district: string | null;
  price: { amount: Money["amount"]; currency: Currency | null } | null;
};

export type LiveHome =
  | { kind: "home" | "room"; home: SharedHome }
  | { kind: "sale"; home: SaleHome }
  | { kind: "project"; home: ProjectHome };

export type SaveHomeResult = "saved" | "full" | "gone" | "not_loaded";
export type RemoveHomeResult = "removed";
export type UndoRemoveResult = "saved" | "full";
export type MoveHomesResult = { handledIds: string[] };

export type SavedHomeRow = {
  homeId: string;
  kind: string;
  district: string | null;
  savedAt: Date;
  priceAmount?: number | null;
  priceCurrency?: string | null;
};

export type SavedHomeView =
  | (LiveHome & {
      status: "live";
      id: string;
      storedIds: string[];
      savedAt: string;
      districtSlug: string | null;
      priceWhenSaved?: Money;
    })
  | {
      status: "gone" | "not_loaded";
      id: string;
      storedIds: string[];
      savedAt: string;
      kind: SavedHomeKind;
      districtSlug: string | null;
      districtName: string | null;
    };

export function kindOfFacts(facts: Pick<Facts, "homeKind">): "home" | "room" {
  return isRoom(facts.homeKind) ? "room" : "home";
}

export function rentalSummary(
  facts: Pick<Facts, "homeKind" | "district" | "rent">,
): SavedSummary {
  const { district, rent } = facts;
  return { kind: kindOfFacts(facts), district, price: rent };
}

export function saleSummary({
  district,
  salePrice,
}: Pick<SaleFacts, "district" | "salePrice">): SavedSummary {
  return { kind: "sale", district, price: salePrice };
}

export function projectSummary({
  district,
  priceFrom,
}: Pick<ProjectFacts, "district" | "priceFrom">): SavedSummary {
  return { kind: "project", district, price: priceFrom };
}

export function summaryOf(live: LiveHome): SavedSummary {
  if (live.kind === "sale") return saleSummary(live.home.facts);
  if (live.kind === "project") return projectSummary(live.home.facts);
  return rentalSummary(live.home.facts);
}

export function priceWhenSaved(
  {
    priceAmount,
    priceCurrency,
  }: Pick<SavedHomeRow, "priceAmount" | "priceCurrency">,
  current: SavedSummary["price"],
): Money | undefined {
  if (priceAmount == null || !current?.currency) return undefined;
  if (priceCurrency !== current.currency) return undefined;
  if (Math.round(priceAmount) === Math.round(current.amount)) return undefined;
  return { amount: priceAmount, currency: current.currency };
}

export function normalizeKind(value: string): SavedHomeKind {
  return savedHomeKindSchema.catch("home").parse(value);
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
