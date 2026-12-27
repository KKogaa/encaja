import {
  detailRows,
  moneyRow,
  notStated,
  roomFactEntries,
  tenantConditionText,
  tenantLabel,
  type FactRow,
} from "@/modules/listings/fact-rows";
import { isRoom } from "@/modules/listings/home-kind";
import { featureLabels, features } from "@/modules/needs/labels";
import type { Needs } from "@/modules/needs/schema";
import { needLabels } from "@/modules/shortlist/labels";
import { costRow } from "@/modules/shortlist/match-rows";
import type { Check, Match, NeedKey } from "@/modules/shortlist/schema";

export const compareLimits = { min: 2, max: 5 };

export type Cell = { value: string; missing: boolean; broken: boolean };
export type CompareRow = { label: string; cells: Cell[] };
export type Comparison = { rows: CompareRow[]; same: CompareRow[] };

type Subject = {
  label: string;
  need?: NeedKey;
  fact: (home: Match) => Omit<FactRow, "label">;
  alwaysShown?: boolean;
};

type Ranked = { row: CompareRow; rank: number; hidden: boolean };

const verdicts: Record<Check["outcome"], Omit<FactRow, "label">> = {
  met: { value: "Cumple", missing: false },
  broken: { value: "No cumple", missing: false },
  unknown: { value: notStated, missing: true },
};

function outcomeOf(home: Match, need: NeedKey | undefined) {
  return home.checks.find((check) => check.need === need)?.outcome;
}

function detail({ listing }: Match, label: string): Omit<FactRow, "label"> {
  const found = detailRows(listing.facts).find((row) => row.label === label);
  return found ?? verdicts.unknown;
}

const notApplicable: Omit<FactRow, "label"> = {
  value: "no aplica",
  missing: true,
};

function bedroomsDetail(home: Match): Omit<FactRow, "label"> {
  if (isRoom(home.listing.facts.homeKind)) return notApplicable;
  return detail(home, "Dormitorios");
}

const sharedHomeLabels = ["Baño", "Personas en el depa"];

function roomDetail(
  { listing: { facts } }: Match,
  label: string,
): Omit<FactRow, "label"> {
  const value = roomFactEntries(facts).find(
    (entry) => entry.label === label,
  )?.value;
  if (value) return { value, missing: false };
  return facts.homeKind === "whole_home" && sharedHomeLabels.includes(label)
    ? notApplicable
    : verdicts.unknown;
}

function tenantDetail(home: Match): Omit<FactRow, "label"> {
  const condition = tenantConditionText(home.listing.facts.tenantPreference);
  return condition
    ? { value: `El aviso pide: ${condition}`, missing: false }
    : roomDetail(home, tenantLabel);
}

function roomSubjects(needs: Needs, homes: Match[]): Subject[] {
  const room = homes.find(({ listing }) => isRoom(listing.facts.homeKind));
  if (!room) return [];
  const inOtherRows = [
    tenantLabel,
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

function subjects(needs: Needs, homes: Match[]): Subject[] {
  const converted = (money: (home: Match) => string | null | undefined) =>
    homes.some((home) => {
      const currency = money(home);
      return Boolean(currency) && currency !== needs.budget.currency;
    });
  return [
    {
      label: "Costo al mes",
      need: "budget",
      fact: ({ cost }) => costRow(cost),
    },
    {
      label: needLabels.districts,
      need: "districts",
      fact: (home) => verdicts[outcomeOf(home, "districts") ?? "unknown"],
    },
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
      .filter((feature) => needs[feature])
      .map((feature) => ({
        label: featureLabels[feature],
        need: feature,
        fact: (home: Match) => verdicts[outcomeOf(home, feature) ?? "unknown"],
      })),
    ...roomSubjects(needs, homes),
  ];
}

function compared(
  { label, need, fact, alwaysShown }: Subject,
  needs: Needs,
  homes: Match[],
): Ranked {
  const outcomes = homes.map((home) => outcomeOf(home, need));
  const cells = homes.map((home, position) => {
    const { value, missing } = fact(home);
    return { value, missing, broken: outcomes[position] === "broken" };
  });
  const must = need !== undefined && needs[need]?.priority === "must";
  const broken = must && outcomes.includes("broken");
  const unconfirmed = must && outcomes.includes("unknown");
  const problem = broken || unconfirmed;
  const shownLast = need === "budget" ? 2 : 3;
  const rank = broken ? 0 : unconfirmed ? 1 : shownLast;
  const identical =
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

export function compareRows(needs: Needs, homes: Match[]): Comparison {
  const rentIsCost = homes.every(
    ({ listing: { facts } }) =>
      facts.maintenance === "included" &&
      facts.rent?.currency === needs.budget.currency,
  );
  const ranked = subjects(needs, homes)
    .filter(({ label }) => !(rentIsCost && label === "Alquiler"))
    .map((subject) => compared(subject, needs, homes))
    .toSorted((a, b) => a.rank - b.rank);
  const rowsWhere = (hidden: boolean) =>
    ranked.filter((entry) => entry.hidden === hidden).map(({ row }) => row);
  return { rows: rowsWhere(false), same: rowsWhere(true) };
}
