import { z } from "zod";
import type { Coordinates } from "@/modules/shortlist/schema";
import { positionRules } from "./config";
import { listingLink } from "@/modules/listings/links";
import {
  propertyTypeSchema,
  saleConditionSchema,
  saleFactsSchema,
  type SaleFacts,
  type SalePrice,
} from "@/modules/listings/sale-facts";
import { factsSchema, type Facts } from "@/modules/listings/schema";
import { currencySchema } from "@/modules/needs/schema";

const amount = z.number().positive().nullable();
const currency = currencySchema.nullable();
const flag = z.union([z.literal(0), z.literal(1)]).nullable();

function yesOrNo(value: 0 | 1 | null): boolean | null {
  return value === null ? null : value === 1;
}

// Read leniently: a bad pair is dropped, never the home.
const positionColumns = {
  latitude: z.unknown(),
  longitude: z.unknown(),
  location_approximate: z.unknown(),
};

const { south, north, west, east } = positionRules.peru;
const pointInPeru = z.object({
  latitude: z.number().min(south).max(north),
  longitude: z.number().min(west).max(east),
});

function advertPosition(row: {
  latitude?: unknown;
  longitude?: unknown;
  location_approximate?: unknown;
}): Coordinates | undefined {
  const point = pointInPeru.safeParse(row);
  if (!point.success) return undefined;
  const mark = row.location_approximate ?? 0;
  return { ...point.data, approximate: mark !== 0 };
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
  fridge: flag,
  washing_machine: flag,
  last_seen_at: z.iso.datetime(),
  address: z.string().nullable(),
  ...positionColumns,
});

const roomFacts = factsSchema.shape;

const roomRow = viewRow.omit({ bedrooms: true }).extend({
  rental_unit: z.enum(["private_room", "shared_room", "unknown"]),
  bathroom_type: roomFacts.bathroom,
  bills_included: roomFacts.billsIncluded,
  minimum_stay_months: roomFacts.minimumStayMonths,
  max_occupants: roomFacts.maxOccupants,
  current_housemates: roomFacts.currentHousemates,
  tenant_preference: roomFacts.tenantPreference,
});

const saleRow = z.object({
  code: z.string().trim().min(1),
  url: z.string().nullable(),
  property_type: propertyTypeSchema.nullable(),
  sale_price_amount: z.unknown(),
  sale_price_currency: z.unknown(),
  maintenance_included: flag,
  maintenance_amount: amount,
  maintenance_currency: currency,
  area_m2: amount,
  built_area_m2: amount,
  age_years: z.int().nonnegative().nullable(),
  sale_condition: saleConditionSchema.nullable(),
  bedrooms: z.int().nonnegative().nullable(),
  district: z.string().nullable(),
  balcony: flag,
  parking: flag,
  pets_allowed: flag,
  furnished: flag,
  last_seen_at: z.iso.datetime(),
  address: z.string().nullable(),
  ...positionColumns,
});

function words(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .join(" ");
}

const cityWords = /\b(distrito de|lima|peru)\b/g;

function withoutCity(text: string): string {
  return words(words(text).replace(cityWords, " "));
}

function saysOnlyDistrict(address: string, district: string | null): boolean {
  const rest = withoutCity(address);
  return rest === "" || rest === withoutCity(district ?? "");
}

function advertAddress(row: {
  address: string | null;
  district: string | null;
}): string | null {
  const address = saleFactsSchema.shape.address.safeParse(
    row.address?.trim() || null,
  ).data;
  if (!address || saysOnlyDistrict(address, row.district)) return null;
  return address;
}

type CommonRow = Omit<z.infer<typeof viewRow>, "bedrooms">;
type RoomRow = z.infer<typeof roomRow>;
type SaleRow = z.infer<typeof saleRow>;

export const homeColumns = viewRow.keyof().options;
export const roomColumns = roomRow.keyof().options;
export const saleColumns = saleRow.keyof().options;

function toMaintenance(row: {
  maintenance_included: 0 | 1 | null;
  maintenance_amount: number | null;
  maintenance_currency: "PEN" | "USD" | null;
}) {
  if (row.maintenance_included === 1) return "included";
  if (row.maintenance_amount === null) return null;
  return {
    amount: row.maintenance_amount,
    currency: row.maintenance_currency,
  };
}

function toSalePrice(row: SaleRow): SalePrice | null {
  const parsedAmount = amount.safeParse(row.sale_price_amount);
  const parsedCurrency = currency.safeParse(row.sale_price_currency);
  if (!parsedAmount.success || parsedAmount.data === null) return null;
  if (!parsedCurrency.success) return null;
  return {
    amount: parsedAmount.data,
    currency: parsedCurrency.data,
  };
}

function commonFacts(row: CommonRow) {
  return {
    rent:
      row.rent_amount === null
        ? null
        : { amount: row.rent_amount, currency: row.rent_currency },
    maintenance: toMaintenance(row),
    areaM2: row.area_m2,
    district: row.district?.trim() || null,
    balcony: yesOrNo(row.balcony),
    parking: yesOrNo(row.parking),
    petsAllowed: yesOrNo(row.pets_allowed),
    furnished: yesOrNo(row.furnished),
    fridge: yesOrNo(row.fridge),
    washingMachine: yesOrNo(row.washing_machine),
  };
}

function toRoomFacts(row: RoomRow) {
  return {
    ...commonFacts(row),
    homeKind:
      row.rental_unit === "unknown" ? "shared_unclear" : row.rental_unit,
    bedrooms: null,
    bathroom: row.bathroom_type,
    billsIncluded: row.bills_included,
    minimumStayMonths: row.minimum_stay_months,
    maxOccupants: row.max_occupants,
    currentHousemates: row.current_housemates,
    tenantPreference: row.tenant_preference,
  };
}

export type ExtractoHome = {
  code: string;
  facts: Facts;
  url: string | null;
  lastSeenAt: Date;
  address?: string;
  coordinates?: Coordinates;
};

function toHome(
  row: CommonRow,
  stated: unknown,
  context: z.RefinementCtx,
): ExtractoHome {
  const facts = factsSchema.safeParse(stated);
  if (!facts.success) {
    context.addIssue({ code: "custom", message: "Unacceptable facts" });
    return z.NEVER;
  }
  const address = advertAddress(row);
  const coordinates = advertPosition(row);
  return {
    code: row.code,
    facts: facts.data,
    url: row.url === null ? null : listingLink(row.url),
    lastSeenAt: new Date(row.last_seen_at),
    ...(address && { address }),
    ...(coordinates && { coordinates }),
  };
}

export const extractoHomeSchema = viewRow.transform((row, context) =>
  toHome(
    row,
    { ...commonFacts(row), homeKind: "whole_home", bedrooms: row.bedrooms },
    context,
  ),
);

export const extractoRoomSchema = roomRow.transform((row, context) =>
  toHome(row, toRoomFacts(row), context),
);

export type ExtractoSale = {
  code: string;
  facts: SaleFacts;
  url: string | null;
  lastSeenAt: Date;
  coordinates?: Coordinates;
};

export const extractoSaleSchema = saleRow.transform(
  (row, context): ExtractoSale => {
    const facts = saleFactsSchema.safeParse({
      propertyType: row.property_type,
      salePrice: toSalePrice(row),
      maintenance: toMaintenance(row),
      areaM2: row.area_m2,
      builtAreaM2: row.built_area_m2,
      ageYears: row.age_years,
      saleCondition: row.sale_condition,
      bedrooms: row.bedrooms,
      district: row.district?.trim() || null,
      balcony: yesOrNo(row.balcony),
      parking: yesOrNo(row.parking),
      petsAllowed: yesOrNo(row.pets_allowed),
      furnished: yesOrNo(row.furnished),
      address: advertAddress(row),
    });
    if (!facts.success) {
      context.addIssue({ code: "custom", message: "Unacceptable sale facts" });
      return z.NEVER;
    }
    const coordinates = advertPosition(row);
    return {
      code: row.code,
      facts: facts.data,
      url: row.url === null ? null : listingLink(row.url),
      lastSeenAt: new Date(row.last_seen_at),
      ...(coordinates && { coordinates }),
    };
  },
);
