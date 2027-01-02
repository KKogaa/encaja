import {
  detailRows,
  equipmentText,
  moneyRow,
  notStated,
  roomFactEntries,
  tenantConditionText,
  tenantLabel,
  type FactRow,
} from "@/modules/listings/fact-rows";
import { isRoom } from "@/modules/listings/home-kind";
import {
  equipment,
  equipmentLabel,
  featureLabels,
  features,
  isEquipment,
  type Equipment,
} from "@/modules/needs/labels";
import type { Needs } from "@/modules/needs/schema";
import { needLabels } from "@/modules/shortlist/labels";
import { rentalMapPlace, type MapPlace } from "@/modules/shortlist/map-place";
import { costRow } from "@/modules/shortlist/match-rows";
import {
  distanceFromAskedPlace,
  shortNearText,
} from "@/modules/shortlist/nearness";
import type { Check, Match, NeedKey } from "@/modules/shortlist/schema";

export const compareLimits = { min: 2, max: 5 };

export type Cell = {
  value: string;
  note?: string;
  missing: boolean;
  broken: boolean;
  parts?: Cell[];
  map?: MapPlace;
};
export type CompareRow = { label: string; cells: Cell[] };
export type Comparison = { rows: CompareRow[]; same: CompareRow[] };

export type Fact = Pick<FactRow, "value" | "missing"> &
  Pick<Cell, "parts" | "note" | "map">;

type Assessed<Need extends string> = {
  checks: { need: Need; outcome: Check["outcome"] }[];
};

export type Subject<Home, Need extends string> = {
  label: string;
  need?: Need;
  judges?: (home: Home) => boolean;
  fact: (home: Home) => Fact;
  alwaysShown?: boolean;
};

type Judged<Need extends string> = Partial<
  Record<Need, { priority: "must" | "nice" }>
>;

type Ranked = { row: CompareRow; rank: number; hidden: boolean };

export const verdicts: Record<Check["outcome"], Fact> = {
  met: { value: "Cumple", missing: false },
  broken: { value: "No cumple", missing: false },
  unknown: { value: notStated, missing: true },
};

export function outcomeOf<Need extends string>(
  home: Assessed<Need>,
  need: Need | undefined,
) {
  return home.checks.find((check) => check.need === need)?.outcome;
}

function detail({ listing }: Match, label: string): Fact {
  const found = detailRows(listing.facts).find((row) => row.label === label);
  return found ?? verdicts.unknown;
}

export const addressLabel = "Dirección";

export function addressFact(
  address: string | null | undefined,
  map: MapPlace | undefined,
): Fact {
  const fact = address ? { value: address, missing: false } : verdicts.unknown;
  return { ...fact, map };
}

function sharedAddressFact({ listing }: Match): Fact {
  if (listing.sharedBy === undefined) return verdicts.unknown;
  return addressFact(listing.address, rentalMapPlace(listing));
}

const notApplicable: Fact = {
  value: "no aplica",
  missing: true,
};

function bedroomsDetail(home: Match): Fact {
  if (isRoom(home.listing.facts.homeKind)) return notApplicable;
  return detail(home, "Dormitorios");
}

const sharedHomeLabels = ["Baño", "Personas en el depa"];
const applianceLabels = equipment
  .filter((thing) => thing !== "furnished")
  .map((thing) => featureLabels[thing]);

function roomDetail({ listing: { facts } }: Match, label: string): Fact {
  const value = roomFactEntries(facts).find(
    (entry) => entry.label === label,
  )?.value;
  if (value) return { value, missing: false };
  return facts.homeKind === "whole_home" && sharedHomeLabels.includes(label)
    ? notApplicable
    : verdicts.unknown;
}

function tenantDetail(home: Match): Fact {
  const condition = tenantConditionText(home.listing.facts.tenantPreference);
  return condition
    ? { value: `El aviso pide: ${condition}`, missing: false }
    : roomDetail(home, tenantLabel);
}

function roomSubjects(needs: Needs, homes: Match[]): Subject<Match, NeedKey>[] {
  const room = homes.find(({ listing }) => isRoom(listing.facts.homeKind));
  if (!room) return [];
  const inOtherRows = [
    tenantLabel,
    ...applianceLabels,
    ...features
      .filter((feature) => needs[feature])
      .map((feature) => featureLabels[feature]),
  ];
  return [
    ...roomFactEntries(room.listing.facts)
      .filter(({ label }) => !inOtherRows.includes(label))
      .map(({ label }) => ({
        label,
        fact: (home: Match) => roomDetail(home, label),
      })),
    { label: tenantLabel, fact: tenantDetail },
  ];
}

function equipmentLine({ listing }: Match, thing: Equipment): Cell {
  const has = listing.facts[thing];
  return has === null
    ? {
        value: `${featureLabels[thing]}: ${notStated}`,
        missing: true,
        broken: false,
      }
    : { value: equipmentText(thing, has), missing: false, broken: !has };
}

function equipmentFact(home: Match, things: Equipment[]): Fact {
  const parts = things.map((thing) => equipmentLine(home, thing));
  if (parts.every(({ missing }) => missing)) return verdicts.unknown;
  return {
    value: parts.map(({ value }) => value).join(", "),
    missing: parts.some(({ missing }) => missing),
    parts,
  };
}

export const nearLabel = "Cerca de";

function nearSubjects(needs: Needs): Subject<Match, NeedKey>[] {
  if (!needs.near) return [];
  return [
    {
      label: nearLabel,
      need: "near",
      fact: (home) => {
        const distance = distanceFromAskedPlace(needs, home.listing);
        const outcome = outcomeOf(home, "near");
        if (!distance || outcome === "unknown") return verdicts.unknown;
        return {
          value: shortNearText(distance, outcome === "met"),
          missing: false,
        };
      },
    },
  ];
}

function subjects(needs: Needs, homes: Match[]): Subject<Match, NeedKey>[] {
  const converted = (money: (home: Match) => string | null | undefined) =>
    homes.some((home) => {
      const currency = money(home);
      return Boolean(currency) && currency !== needs.budget.currency;
    });
  const wished = equipment.filter((thing) => needs[thing]?.priority === "nice");
  return [
    {
      label: "Costo al mes",
      need: "budget",
      fact: ({ cost }) => costRow(cost),
    },
    ...(needs.districts
      ? [
          {
            label: needLabels.districts,
            need: "districts" as const,
            fact: (home: Match) =>
              verdicts[outcomeOf(home, "districts") ?? "unknown"],
          },
        ]
      : []),
    ...(homes.some(({ listing }) => listing.sharedBy !== undefined)
      ? [
          {
            label: addressLabel,
            fact: sharedAddressFact,
            alwaysShown: true,
          },
        ]
      : []),
    ...nearSubjects(needs),
    {
      label: "Alquiler",
      fact: ({ listing }) => moneyRow("Alquiler", listing.facts.rent),
      alwaysShown: converted(({ listing }) => listing.facts.rent?.currency),
    },
    {
      label: "Mantenimiento",
      fact: (home) => detail(home, "Mantenimiento"),
      alwaysShown: converted(({ listing: { facts } }) =>
        facts.maintenance === "included" ? null : facts.maintenance?.currency,
      ),
    },
    {
      label: needLabels.bedrooms,
      need: "bedrooms",
      fact: bedroomsDetail,
    },
    {
      label: needLabels.areaM2,
      need: "areaM2",
      fact: (home) => detail(home, "Área"),
    },
    ...features
      .filter(
        (feature) =>
          needs[feature] && !(isEquipment(feature) && wished.includes(feature)),
      )
      .map((feature) => ({
        label: featureLabels[feature],
        need: feature,
        fact: (home: Match) => verdicts[outcomeOf(home, feature) ?? "unknown"],
      })),
    ...(wished.length > 0
      ? [
          {
            label: equipmentLabel,
            fact: (home: Match) => equipmentFact(home, wished),
          },
        ]
      : []),
    ...roomSubjects(needs, homes),
  ];
}

function compared<Home extends Assessed<Need>, Need extends string>(
  { label, need, judges, fact, alwaysShown }: Subject<Home, Need>,
  needs: Judged<Need>,
  homes: Home[],
): Ranked {
  const outcomes = homes.map((home) =>
    (judges?.(home) ?? true) ? outcomeOf(home, need) : undefined,
  );
  const cells = homes.map((home, position) => {
    return { ...fact(home), broken: outcomes[position] === "broken" };
  });
  const must = need !== undefined && needs[need]?.priority === "must";
  const broken = must && outcomes.includes("broken");
  const unconfirmed = must && outcomes.includes("unknown");
  const problem = broken || unconfirmed;
  const shownLast = need === "budget" ? 2 : 3;
  const rank = broken ? 0 : unconfirmed ? 1 : shownLast;
  const identical =
    cells.length > 1 &&
    new Set(cells.map((cell) => `${cell.value}|${cell.broken}`)).size === 1;
  return {
    row: { label: problem ? `${label} (obligatorio)` : label, cells },
    rank,
    hidden:
      rank === 3 &&
      identical &&
      !alwaysShown &&
      !cells.some(({ missing }) => missing),
  };
}

export function rankedRows<Home extends Assessed<Need>, Need extends string>(
  subjects: Subject<Home, Need>[],
  needs: Judged<Need>,
  homes: Home[],
): Comparison {
  const ranked = subjects
    .map((subject) => compared(subject, needs, homes))
    .toSorted((a, b) => a.rank - b.rank);
  const rowsWhere = (hidden: boolean) =>
    ranked.filter((entry) => entry.hidden === hidden).map(({ row }) => row);
  return { rows: rowsWhere(false), same: rowsWhere(true) };
}

export function compareRows(needs: Needs, homes: Match[]): Comparison {
  const rentIsCost = homes.every(
    ({ listing: { facts } }) =>
      facts.maintenance === "included" &&
      facts.rent?.currency === needs.budget.currency,
  );
  return rankedRows(
    subjects(needs, homes).filter(
      ({ label }) => !(rentIsCost && label === "Alquiler"),
    ),
    needs,
    homes,
  );
}
