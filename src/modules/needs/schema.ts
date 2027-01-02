import { z } from "zod";
import { byFeature } from "./labels";
import { nearConfig } from "./near-config";

export const prioritySchema = z.enum(["must", "nice"]);
export const currencySchema = z.enum(["PEN", "USD"]);
export const operationSchema = z.enum(["rent", "buy"]);
export const askedKindSchema = z.enum(["whole_home", "room", "either"]);

const featureSchema = z.strictObject({ priority: prioritySchema });
const districtsSchema = z.strictObject({
  slugs: z.array(z.string().min(1)).min(1),
  priority: prioritySchema,
});
const nearSchema = z.strictObject({
  place: z.string().min(1),
  name: z.string().min(1).max(nearConfig.maxNameLength),
  maxMeters: z
    .int()
    .min(nearConfig.minMeters)
    .max(nearConfig.maxMeters)
    .default(nearConfig.defaultMeters),
  priority: prioritySchema.default("must"),
});
const minimumSchema = z.strictObject({
  min: z.int().positive(),
  priority: prioritySchema,
});

export const purchaseBudgetSchema = z.strictObject({
  maxTotal: z.int().positive(),
  currency: currencySchema,
  priority: prioritySchema,
});

export const purchaseNeedFieldsSchema = z.strictObject({
  operation: z.literal("buy"),
  budget: purchaseBudgetSchema,
  districts: districtsSchema.optional(),
  near: nearSchema.optional(),
  bedrooms: minimumSchema.optional(),
  areaM2: minimumSchema.optional(),
  balcony: featureSchema.optional(),
  parking: featureSchema.optional(),
  petsAllowed: featureSchema.optional(),
  furnished: featureSchema.optional(),
});

/** A renter's needs; an absent key means the renter did not state that need. */
export const needFieldsSchema = z.strictObject({
  operation: z.literal("rent").optional(),
  /** Monthly ceiling for rent plus maintenance. */
  budget: z.strictObject({
    maxMonthly: z.int().positive(),
    currency: currencySchema,
    priority: prioritySchema,
  }),
  /** Any one of these districts satisfies the need. */
  districts: districtsSchema.optional(),
  near: nearSchema.optional(),
  bedrooms: minimumSchema.optional(),
  areaM2: minimumSchema.optional(),
  ...byFeature(() => featureSchema.optional()),
  homeKind: askedKindSchema.exclude(["whole_home"]).optional(),
});

function saysWhere({ districts, near }: { districts?: object; near?: object }) {
  return Boolean(districts ?? near);
}
const whereMissing = {
  message: "A search needs a district or a place",
  path: ["districts"],
};

export const purchaseNeedsSchema = purchaseNeedFieldsSchema.refine(
  saysWhere,
  whereMissing,
);
export const needsSchema = needFieldsSchema.refine(saysWhere, whereMissing);

export const searchNeedsSchema = z.union([purchaseNeedsSchema, needsSchema]);

export const draftNeedsSchema = z.union([
  purchaseNeedFieldsSchema.partial().required({ operation: true }),
  needFieldsSchema.partial(),
]);

export type Priority = z.infer<typeof prioritySchema>;
export type Currency = z.infer<typeof currencySchema>;
export type Operation = z.infer<typeof operationSchema>;
export type AskedKind = z.infer<typeof askedKindSchema>;
export type PurchaseBudget = z.infer<typeof purchaseBudgetSchema>;
export type Near = z.infer<typeof nearSchema>;
export type PurchaseNeeds = z.infer<typeof purchaseNeedsSchema>;
export type Needs = z.infer<typeof needsSchema>;
export type SearchNeeds = z.infer<typeof searchNeedsSchema>;

export function isPurchase(needs: object): needs is PurchaseNeeds {
  return "operation" in needs && needs.operation === "buy";
}

export function operationOf(needs: object): Operation {
  return isPurchase(needs) ? "buy" : "rent";
}
