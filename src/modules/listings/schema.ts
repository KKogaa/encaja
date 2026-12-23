import { z } from "zod";
import { currencySchema } from "@/modules/needs/schema";

function positiveNumber(error: string) {
  return z.number({ error }).positive({ error });
}

function moneyOf(error: string) {
  return z.object({
    amount: positiveNumber(error),
    currency: currencySchema.nullable(),
  });
}

const maintenanceError = "El mantenimiento debe ser un número mayor que 0.";
const bedroomsError = "Los dormitorios van en número entero: 0 o más.";

export const factsSchema = z.object({
  rent: moneyOf("El alquiler debe ser un número mayor que 0.").nullable(),
  maintenance: z
    .union([moneyOf(maintenanceError), z.literal("included")], {
      error: maintenanceError,
    })
    .nullable(),
  areaM2: positiveNumber("El área debe ser un número mayor que 0.").nullable(),
  bedrooms: z
    .int({ error: bedroomsError })
    .nonnegative({ error: bedroomsError })
    .nullable(),
  district: z.string().min(1).max(60).nullable(),
});

export const sourceUrlSchema = z.url({ protocol: /^https?$/ }).max(2048);

export const factKeySchema = factsSchema.keyof();

export const listingSchema = z
  .object({
    facts: factsSchema,
    /** The facts the renter typed or corrected; the rest were read from the text. */
    providedByRenter: z.array(factKeySchema).default([]),
    source: z.object({
      kind: z.enum(["pasted", "manual"]),
      permission: z.literal("none"),
      url: sourceUrlSchema.nullable(),
    }),
  })
  .superRefine(({ facts, source }, context) => {
    if (source.kind !== "manual") return;
    if (!facts.rent?.currency)
      context.addIssue({
        code: "custom",
        message: "Falta el alquiler y su moneda.",
      });
    if (!facts.district)
      context.addIssue({ code: "custom", message: "Falta el distrito." });
  });

export const correctionSchema = z.object({
  id: z.string().min(1).max(64),
  facts: factsSchema,
});

export const listingsSchema = z.array(listingSchema);

export type Money = z.infer<ReturnType<typeof moneyOf>>;
export type Facts = z.infer<typeof factsSchema>;
export type FactKey = z.infer<typeof factKeySchema>;
export type Listing = z.infer<typeof listingSchema>;
export type SavedListing = Listing & { id: string };
export type Correction = z.infer<typeof correctionSchema>;
