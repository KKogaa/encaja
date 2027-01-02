import { z } from "zod";
import { byFeature } from "@/modules/needs/labels";
import { currencySchema } from "@/modules/needs/schema";
import { visitSchema } from "@/modules/visits/schema";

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

function orNotStated<Schema extends z.ZodType>(schema: Schema) {
  return schema.nullable().default(null);
}

const yesNoOrNotStated = orNotStated(z.boolean());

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
  ...byFeature(() => yesNoOrNotStated),
  homeKind: orNotStated(
    z.enum(["whole_home", "private_room", "shared_room", "shared_unclear"]),
  ),
  bathroom: orNotStated(z.enum(["private", "shared"])),
  billsIncluded: orNotStated(z.enum(["all", "some", "none"])),
  minimumStayMonths: orNotStated(z.int().positive()),
  maxOccupants: orNotStated(z.int().positive()),
  currentHousemates: orNotStated(z.int().nonnegative()),
  tenantPreference: orNotStated(
    z.enum([
      "mujeres",
      "solo mujeres",
      "hombres",
      "solo hombres",
      "estudiantes",
      "solo estudiantes",
      "indistinto",
    ]),
  ),
});

export const sourceUrlSchema = z.url({ protocol: /^https?$/ }).max(2048);

export const advertSchema = z.object({
  site: z.string().min(1).max(253),
  url: sourceUrlSchema,
  price: z
    .object({
      amount: z.number().positive(),
      currency: currencySchema.nullable(),
    })
    .optional(),
});

export type Advert = z.infer<typeof advertSchema>;

export const sharedSourceSchema = z.object({
  url: sourceUrlSchema.nullable(),
  adverts: z.array(advertSchema).min(2).optional(),
});

export type SharedSource = z.infer<typeof sharedSourceSchema>;

export const factKeySchema = factsSchema.keyof();

export const listingSchema = z
  .object({
    facts: factsSchema,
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
        path: ["facts", "rent"],
        message: "Falta el alquiler y su moneda.",
      });
    if (!facts.district)
      context.addIssue({
        code: "custom",
        path: ["facts", "district"],
        message: "Falta el distrito.",
      });
  });

export const correctionSchema = z.object({
  id: z.string().min(1).max(64),
  before: factsSchema,
  facts: factsSchema,
});

export const mergeSchema = z.object({
  id: z.string().min(1).max(64),
  before: listingSchema,
  added: listingSchema,
});

export const listingsSchema = z.array(listingSchema);

export const listingsToSaveSchema = z.array(
  z.intersection(listingSchema, z.object({ visit: visitSchema.optional() })),
);

export type Money = z.infer<ReturnType<typeof moneyOf>>;
export type Facts = z.infer<typeof factsSchema>;
export type FactKey = z.infer<typeof factKeySchema>;
export type Listing = z.infer<typeof listingSchema>;
export type ListingToSave = z.infer<typeof listingsToSaveSchema>[number];
export type SavedListing = Listing & { id: string };
export type Correction = z.infer<typeof correctionSchema>;
export type Merge = z.infer<typeof mergeSchema>;
