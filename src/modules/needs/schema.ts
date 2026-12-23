import { z } from "zod";

export const prioritySchema = z.enum(["must", "nice"]);
export const currencySchema = z.enum(["PEN", "USD"]);

const featureSchema = z.strictObject({ priority: prioritySchema });

/** A renter's needs; an absent key means the renter did not state that need. */
export const needsSchema = z.strictObject({
  /** Monthly ceiling for rent plus maintenance. */
  budget: z.strictObject({
    maxMonthly: z.int().positive(),
    currency: currencySchema,
    priority: prioritySchema,
  }),
  /** Any one of these districts satisfies the need. */
  districts: z.strictObject({
    slugs: z.array(z.string().min(1)).min(1),
    priority: prioritySchema,
  }),
  bedrooms: z
    .strictObject({ min: z.int().positive(), priority: prioritySchema })
    .optional(),
  areaM2: z
    .strictObject({ min: z.int().positive(), priority: prioritySchema })
    .optional(),
  balcony: featureSchema.optional(),
  parking: featureSchema.optional(),
  petsAllowed: featureSchema.optional(),
  furnished: featureSchema.optional(),
});

export type Priority = z.infer<typeof prioritySchema>;
export type Currency = z.infer<typeof currencySchema>;
export type Needs = z.infer<typeof needsSchema>;
