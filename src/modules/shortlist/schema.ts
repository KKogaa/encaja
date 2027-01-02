import { z } from "zod";
import { exchangeRateSchema } from "@/modules/exchange-rate/schema";
import {
  factsSchema,
  listingSchema,
  sharedSourceSchema,
} from "@/modules/listings/schema";
import {
  currencySchema,
  needFieldsSchema,
  prioritySchema,
} from "@/modules/needs/schema";

export const maxMatches = 5;
export const maxListed = 20;

export const needKeySchema = needFieldsSchema
  .omit({ homeKind: true, operation: true })
  .keyof();
export const monthlyCostSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("complete"),
    amount: z.number().positive(),
    currency: currencySchema,
  }),
  z.object({
    status: z.literal("incomplete"),
    amount: z.number().positive(),
    currency: currencySchema,
  }),
  z.object({ status: z.literal("unknown") }),
]);

export const checkSchema = z.object({
  need: needKeySchema,
  priority: prioritySchema,
  outcome: z.enum(["met", "broken", "unknown"]),
});

const claimSchema = z.object({
  need: needKeySchema,
  priority: prioritySchema,
  text: z.string().min(1).max(160),
  alsoAbout: z.array(needKeySchema).optional(),
});
const claimsSchema = z.array(claimSchema).max(needKeySchema.options.length);

export const explanationSchema = z.object({
  unknowns: claimsSchema,
  tradeoffs: claimsSchema,
  reasons: claimsSchema,
});

export const importanceSchema = z.object({
  rank: z.int(),
  tradeoffs: z.array(needKeySchema),
  reasons: z.array(needKeySchema),
});

const ownListingSchema = z.intersection(
  listingSchema,
  z.object({ id: z.string().optional(), sharedBy: z.undefined().optional() }),
);

const photoAddress = z
  .string()
  .regex(/^\/fotos\/(?:[\w-]{1,64}|p_[\w-]+)\/[0-9a-f]{16}$/);

export const homePhotosSchema = z.object({
  first: photoAddress,
  total: z.int().positive(),
  rest: z.array(photoAddress).optional(),
  site: z.string().optional(),
});

export const coordinatesSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  approximate: z.boolean(),
});

export const homeDistanceSchema = z.object({
  place: z.string(),
  meters: z.int().min(0),
  kind: z.enum(["inside", "measured", "at_least"]),
});

export const nearCountsSchema = z.object({
  confirmed: z.int().min(0),
  unconfirmed: z.int().min(0),
});

export const sharedHomeSchema = z.object({
  id: z.string(),
  facts: factsSchema,
  source: sharedSourceSchema,
  sharedBy: z.string(),
  lastSeenAt: z.coerce.date().optional(),
  photos: homePhotosSchema.optional(),
  address: z.string().optional(),
  coordinates: coordinatesSchema.optional(),
  distance: homeDistanceSchema.optional(),
});

export const leftOutSchema = z.object({
  total: z.int().min(0),
  excluded: z.partialRecord(needKeySchema, z.int().min(0)),
  converts: z.boolean(),
  near: nearCountsSchema.optional(),
});

const rankedListingSchema = z.union([ownListingSchema, sharedHomeSchema]);

export const matchSchema = z.object({
  listing: rankedListingSchema,
  cost: monthlyCostSchema,
  checks: z.array(checkSchema),
  explanation: explanationSchema,
  assumedCost: z.number().positive().optional(),
  wishesCountedAsMet: z.int().positive().optional(),
  distanceBand: z.int().min(0).optional(),
});

export const alternativesSchema = z.object({
  wholeHomes: z.int().min(0),
  wholeHomesFrom: z.number().positive().optional(),
  districts: z.array(z.object({ slug: z.string(), homes: z.int().positive() })),
  outOfReach: z.literal(true).optional(),
});

export const shortlistSchema = z.object({
  rate: z.union([
    exchangeRateSchema,
    z.literal("not_needed"),
    z.literal("unavailable"),
  ]),
  result: z.discriminatedUnion("status", [
    z.object({ status: z.literal("no_listings") }),
    z.object({
      status: z.literal("ranked"),
      matches: z.array(matchSchema).min(1).max(maxListed),
    }),
    z.object({
      status: z.literal("nothing_fits"),
      need: needKeySchema,
      excluded: z.int().positive(),
      total: z.int().positive(),
    }),
  ]),
  alternatives: alternativesSchema.optional(),
  near: nearCountsSchema.optional(),
});

export type Coordinates = z.infer<typeof coordinatesSchema>;
export type HomeDistance = z.infer<typeof homeDistanceSchema>;
export type NearCounts = z.infer<typeof nearCountsSchema>;
export type SharedHome = z.infer<typeof sharedHomeSchema>;
export type HomePhotos = z.infer<typeof homePhotosSchema>;
export type RankedListing = z.infer<typeof rankedListingSchema>;
export type NeedKey = z.infer<typeof needKeySchema>;
export type MonthlyCost = z.infer<typeof monthlyCostSchema>;
export type Check = z.infer<typeof checkSchema>;
export type Claim = z.infer<typeof claimSchema>;
export type Explanation = z.infer<typeof explanationSchema>;
export type Importance = z.infer<typeof importanceSchema>;
export type Match = z.infer<typeof matchSchema>;
export type Alternatives = z.infer<typeof alternativesSchema>;
export type ShortlistResult = z.infer<typeof shortlistSchema>;
