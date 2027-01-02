import { formatMoney } from "@/modules/listings/fact-rows";
import type { SaleFacts } from "@/modules/listings/sale-facts";
import { featureLabels } from "@/modules/needs/labels";
import type { PurchaseNeeds } from "@/modules/needs/schema";
import { needLabels } from "@/modules/shortlist/labels";
import { saleMapPlace } from "@/modules/shortlist/map-place";
import { formatArea, formatPerM2Amount } from "@/modules/shortlist/rank-sales";
import {
  pricePerM2Value,
  saleMaintenanceValue,
} from "@/modules/shortlist/sale-rows";
import type { SaleMatch, SaleNeedKey } from "@/modules/shortlist/sale-schema";
import {
  addressFact,
  addressLabel,
  nearLabel,
  outcomeOf,
  rankedRows,
  verdicts,
  type Comparison,
  type Fact,
  type Subject,
} from "./compare-rows";

export const totalPriceLabel = "Precio total";

function stated(value: string | null, note?: string): Fact {
  return value === null
    ? verdicts.unknown
    : { value, missing: false, ...(note && { note }) };
}

function totalPrice({ totalPrice: total, listing }: SaleMatch): Fact {
  const published = listing.facts.salePrice;
  if (total.status === "unknown")
    return stated(published && formatMoney(published), "sin convertir");
  const converted =
    published?.currency && published.currency !== total.currency;
  return stated(
    formatMoney({
      amount: Math.round(total.amount),
      currency: total.currency,
    }),
    converted ? `Precio del aviso: ${formatMoney(published)}` : undefined,
  );
}

function pricePerM2(match: SaleMatch): Fact {
  const { pricePerM2: price } = match;
  if (price.status === "known")
    return stated(
      formatPerM2Amount(price),
      price.areaKind === "total" ? "área total" : "área construida",
    );
  const value = pricePerM2Value(match);
  return value === null ? verdicts.unknown : { value, missing: true };
}

function area(value: number | null): Fact {
  return stated(value === null ? null : `${formatArea(value)} m²`);
}

function age({ ageYears, saleCondition }: SaleFacts): Fact {
  if (saleCondition === "new") return stated("De estreno");
  if (ageYears === null) return verdicts.unknown;
  return stated(ageYears === 1 ? "1 año" : `${ageYears} años`);
}

function judgedOnBuilt({ listing: { facts } }: SaleMatch): boolean {
  return facts.areaM2 === null && facts.builtAreaM2 !== null;
}

function yesNo(value: boolean | null): Fact {
  return stated(value === null ? null : value ? "Sí" : "No");
}

function sharedAddressFact({ listing }: SaleMatch): Fact {
  const map =
    listing.sharedBy === undefined ? undefined : saleMapPlace(listing);
  return addressFact(listing.facts.address, map);
}

function addressSubjects(
  homes: SaleMatch[],
): Subject<SaleMatch, SaleNeedKey>[] {
  if (homes.every(({ listing }) => listing.sharedBy === undefined)) return [];
  return [
    {
      label: addressLabel,
      fact: sharedAddressFact,
      alwaysShown: true,
    },
  ];
}

function subjects(
  needs: PurchaseNeeds,
  homes: SaleMatch[],
): Subject<SaleMatch, SaleNeedKey>[] {
  return [
    {
      label: totalPriceLabel,
      need: "budget",
      fact: totalPrice,
      alwaysShown: true,
    },
    { label: "Precio por m²", fact: pricePerM2, alwaysShown: true },
    {
      label: "Mantenimiento al mes",
      fact: ({ listing }) => stated(saleMaintenanceValue(listing.facts)),
      alwaysShown: true,
    },
    {
      label: "Área total",
      need: "areaM2",
      judges: (home) => !judgedOnBuilt(home),
      fact: ({ listing }) => area(listing.facts.areaM2),
      alwaysShown: true,
    },
    {
      label: "Área construida",
      need: "areaM2",
      judges: judgedOnBuilt,
      fact: ({ listing }) => area(listing.facts.builtAreaM2),
      alwaysShown: true,
    },
    {
      label: "Antigüedad",
      fact: ({ listing }) => age(listing.facts),
      alwaysShown: true,
    },
    ...(needs.districts
      ? [
          {
            label: needLabels.districts,
            need: "districts" as const,
            fact: (home: SaleMatch) =>
              verdicts[outcomeOf(home, "districts") ?? "unknown"],
          },
        ]
      : []),
    ...addressSubjects(homes),
    ...(needs.near
      ? [
          {
            label: nearLabel,
            need: "near" as const,
            fact: () => verdicts.unknown,
          },
        ]
      : []),
    {
      label: needLabels.bedrooms,
      need: "bedrooms",
      fact: ({ listing: { facts } }) =>
        stated(
          facts.bedrooms === 0
            ? "monoambiente"
            : (facts.bedrooms?.toString() ?? null),
        ),
    },
    {
      label: featureLabels.parking,
      need: "parking",
      fact: ({ listing: { facts } }) => yesNo(facts.parking),
    },
    ...(["balcony", "petsAllowed", "furnished"] as const)
      .filter((feature) => needs[feature])
      .map((feature) => ({
        label: featureLabels[feature],
        need: feature,
        fact: ({ listing: { facts } }: SaleMatch) => yesNo(facts[feature]),
      })),
  ];
}

export function compareSaleRows(
  needs: PurchaseNeeds,
  homes: SaleMatch[],
): Comparison {
  return rankedRows(subjects(needs, homes), needs, homes);
}
