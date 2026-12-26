import { z } from "zod";
import { listingLink } from "@/modules/listings/links";
import { factsSchema, type Facts } from "@/modules/listings/schema";
import { currencySchema } from "@/modules/needs/schema";

const amount = z.number().positive().nullable();
const currency = currencySchema.nullable();
const flag = z.union([z.literal(0), z.literal(1)]).nullable();

function yesOrNo(value: 0 | 1 | null): boolean | null {
  return value === null ? null : value === 1;
}

const viewRow = z.object({
  code: z.string().trim().min(1),
  url: z.string().nullable(),
  rent_amount: amount,
  rent_currency: currency,
  maintenance_included: flag,
  maintenance_amount: amount,
  maintenance_currency: currency,
  area_m2: amount,
  bedrooms: z.int().nonnegative().nullable(),
  district: z.string().nullable(),
  balcony: flag,
  parking: flag,
  pets_allowed: flag,
  furnished: flag,
  last_seen_at: z.iso.datetime(),
});

type ViewRow = z.infer<typeof viewRow>;

export const viewColumns = viewRow.keyof().options;

function toMaintenance(row: ViewRow) {
  if (row.maintenance_included === 1) return "included";
  if (row.maintenance_amount === null) return null;
  return {
    amount: row.maintenance_amount,
    currency: row.maintenance_currency,
  };
}

function toFacts(row: ViewRow) {
  return {
    rent:
      row.rent_amount === null
        ? null
        : { amount: row.rent_amount, currency: row.rent_currency },
    maintenance: toMaintenance(row),
    areaM2: row.area_m2,
    bedrooms: row.bedrooms,
    district: row.district?.trim() || null,
    balcony: yesOrNo(row.balcony),
    parking: yesOrNo(row.parking),
    petsAllowed: yesOrNo(row.pets_allowed),
    furnished: yesOrNo(row.furnished),
  };
}

export type ExtractoHome = {
  code: string;
  facts: Facts;
  url: string | null;
  lastSeenAt: Date;
};

export const extractoHomeSchema = viewRow.transform(
  (row, context): ExtractoHome => {
    const facts = factsSchema.safeParse(toFacts(row));
    if (!facts.success) {
      context.addIssue({ code: "custom", message: "Unacceptable facts" });
      return z.NEVER;
    }
    return {
      code: row.code,
      facts: facts.data,
      url: row.url === null ? null : listingLink(row.url),
      lastSeenAt: new Date(row.last_seen_at),
    };
  },
);
