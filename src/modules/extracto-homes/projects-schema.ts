import { z } from "zod";
import { sourceUrlSchema } from "@/modules/listings/schema";
import { currencySchema } from "@/modules/needs/schema";

export const projectStageSchema = z.enum(["planning", "construction", "ready"]);

const rangeSchema = z.object({
  min: z.number().nonnegative(),
  max: z.number().nonnegative(),
});

/** A new building project: a "from" price and ranges, never one home's facts. */
export const projectFactsSchema = z.object({
  priceFrom: z
    .object({
      amount: z.number().positive(),
      currency: currencySchema.nullable(),
    })
    .nullable(),
  areaM2: rangeSchema.nullable(),
  bedrooms: rangeSchema.nullable(),
  district: z.string().min(1).max(60).nullable(),
  stage: projectStageSchema.nullable(),
});

export type ProjectStage = z.infer<typeof projectStageSchema>;
export type ProjectRange = z.infer<typeof rangeSchema>;
export type ProjectFacts = z.infer<typeof projectFactsSchema>;

const area = z.number().positive().nullable().catch(null);
const rooms = z.int().nonnegative().nullable().catch(null);

const projectRow = z.object({
  code: z.string().trim().min(1),
  url: z.string().nullable(),
  price_from_amount: z.number().positive().nullable().catch(null),
  price_from_currency: currencySchema.nullable().catch(null),
  area_min_m2: area,
  area_max_m2: area,
  bedrooms_min: rooms,
  bedrooms_max: rooms,
  district: z.string().trim().max(60).nullable().catch(null),
  stage: projectStageSchema.nullable().catch(null),
  last_seen_at: z.iso.datetime(),
});

export const projectColumns = projectRow.keyof().options;

/** One stated end is not a range: the other one is unknown. */
function toRange(min: number | null, max: number | null): ProjectRange | null {
  if (min === null || max === null || min > max) return null;
  return { min, max };
}

export const extractoProjectSchema = projectRow.transform((row) => ({
  code: row.code,
  url: sourceUrlSchema.nullable().catch(null).parse(row.url),
  lastSeenAt: new Date(row.last_seen_at),
  facts: {
    priceFrom:
      row.price_from_amount === null
        ? null
        : {
            amount: row.price_from_amount,
            currency: row.price_from_currency,
          },
    areaM2: toRange(row.area_min_m2, row.area_max_m2),
    bedrooms: toRange(row.bedrooms_min, row.bedrooms_max),
    district: row.district || null,
    stage: row.stage,
  } satisfies ProjectFacts,
}));

export type ExtractoProject = z.infer<typeof extractoProjectSchema>;
