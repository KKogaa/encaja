import {
  districtFinder,
  officialNamer,
} from "@/modules/districts/find-district";
import type { District } from "@/modules/districts/schema";
import type { ExchangeRate } from "@/modules/exchange-rate/schema";
import type {
  ProjectFacts,
  ProjectRange,
} from "@/modules/extracto-homes/projects-schema";
import { formatMoney, notStated } from "@/modules/listings/fact-rows";
import { featureLabels } from "@/modules/needs/labels";
import type { Currency, PurchaseNeeds } from "@/modules/needs/schema";
import { needLabels } from "./labels";
import { matchConfig } from "./match-config";
import { convertMoney } from "./monthly-cost";
import { ofPlace } from "./nearness";
import { formatArea, isSaleUnconfirmed } from "./rank-sales";
import type { HomePhotos } from "./schema";

export type ProjectHome = {
  id: string;
  facts: ProjectFacts;
  url: string | null;
  sharedBy: string;
  lastSeenAt: Date;
  photos?: HomePhotos;
};

export type ProjectQuestion = {
  key: string;
  label: string;
  text: string;
  must: boolean;
};

export type ProjectMatch = {
  project: ProjectHome;
  /** The "from" price in the buyer's currency; null when it can't be known. */
  priceFrom: { amount: number; currency: Currency } | null;
  unconfirmed: boolean;
  fit: string;
  known: string[];
  questions: ProjectQuestion[];
};

export type ProjectList = {
  rate: ExchangeRate | "not_needed" | "unavailable";
  matches: ProjectMatch[];
};

type Outcome = "met" | "broken" | "unknown" | "not_asked";
type Finder = (name: string) => District | undefined;

const features = ["parking", "balcony", "petsAllowed", "furnished"] as const;

const featureQuestions: Record<(typeof features)[number], string> = {
  parking: "¿Está incluido o se vende aparte?",
  balcony: "¿Las unidades tienen balcón?",
  petsAllowed: "¿El edificio permitirá mascotas?",
  furnished: "¿Se entrega amoblado?",
};

/** Met when every unit reaches the minimum, broken when none does. */
function rangeOutcome(range: ProjectRange | null, min?: number): Outcome {
  if (min === undefined) return "not_asked";
  if (range === null) return "unknown";
  if (range.max < min) return "broken";
  return range.min >= min ? "met" : "unknown";
}

function districtOutcome(
  needs: PurchaseNeeds,
  name: string | null,
  findDistrict: Finder,
): Outcome {
  if (!needs.districts) return "not_asked";
  if (name === null) return "unknown";
  const slug = findDistrict(name)?.slug;
  return slug !== undefined && needs.districts.slugs.includes(slug)
    ? "met"
    : "broken";
}

function budgetOutcome(
  needs: PurchaseNeeds,
  priceFrom: ProjectMatch["priceFrom"],
): Outcome {
  if (priceFrom === null) return "unknown";
  return priceFrom.amount <= needs.budget.maxTotal ? "met" : "broken";
}

/** A project is left out only when it is known to break a must-have. */
function isLeftOut(
  needs: PurchaseNeeds,
  facts: ProjectFacts,
  priceFrom: ProjectMatch["priceFrom"],
  findDistrict: Finder,
): boolean {
  const district = districtOutcome(needs, facts.district, findDistrict);
  const broken = [
    [needs.budget, budgetOutcome(needs, priceFrom)],
    [needs.districts, district === "unknown" ? "broken" : district],
    [needs.bedrooms, rangeOutcome(facts.bedrooms, needs.bedrooms?.min)],
    [needs.areaM2, rangeOutcome(facts.areaM2, needs.areaM2?.min)],
  ] as const;
  return broken.some(
    ([need, outcome]) => need?.priority === "must" && outcome === "broken",
  );
}

export function formatRange(
  { min, max }: ProjectRange,
  format: (value: number) => string = String,
): string {
  return min === max ? format(min) : `${format(min)} a ${format(max)}`;
}

function mayHaveSeveralUnits({ areaM2, bedrooms }: ProjectFacts): boolean {
  return [areaM2, bedrooms].some(
    (range) => range === null || range.min !== range.max,
  );
}

function fitText(
  needs: PurchaseNeeds,
  facts: ProjectFacts,
  priceFrom: ProjectMatch["priceFrom"],
): string {
  const { maxTotal, currency } = needs.budget;
  const maximum = formatMoney({ amount: maxTotal, currency });
  switch (budgetOutcome(needs, priceFrom)) {
    case "broken":
      return `El precio más bajo pasa tu máximo de ${maximum}.`;
    case "met":
      return mayHaveSeveralUnits(facts)
        ? `El precio más bajo entra en tu máximo de ${maximum}. Las unidades más grandes pueden pasarlo.`
        : `El precio más bajo entra en tu máximo de ${maximum}. Confirma el de la unidad que te interese.`;
    default:
      return `No sabemos si entra en tu máximo de ${maximum}.`;
  }
}

const districtNotes: Record<Outcome, string> = {
  met: ", uno de tus distritos",
  broken: ", fuera de tus distritos",
  unknown: "",
  not_asked: "",
};

function bedroomNoun(count: number): string {
  return count === 1 ? "dormitorio" : "dormitorios";
}

function knownTexts(
  needs: PurchaseNeeds,
  facts: ProjectFacts,
  priceFrom: ProjectMatch["priceFrom"],
  findDistrict: Finder,
): string[] {
  const { district, bedrooms, areaM2 } = facts;
  const texts: string[] = [];
  if (district !== null)
    texts.push(
      `Está en ${district}${districtNotes[districtOutcome(needs, district, findDistrict)]}.`,
    );
  if (bedrooms && needs.bedrooms)
    texts.push(
      bedrooms.max === 0
        ? `Solo tiene monoambientes. Buscas ${needs.bedrooms.min} ${bedroomNoun(needs.bedrooms.min)} o más.`
        : `Tiene unidades de ${formatRange(bedrooms, (count) => (count === 0 ? "monoambiente" : String(count)))} ${bedroomNoun(bedrooms.max)}. Buscas ${needs.bedrooms.min} o más.`,
    );
  if (areaM2 && needs.areaM2)
    texts.push(
      `Tiene unidades de ${formatRange(areaM2, formatArea)} m². Buscas ${needs.areaM2.min} o más.`,
    );
  if (priceFrom && mayHaveSeveralUnits(facts))
    texts.push(
      `El aviso no dice qué unidad cuesta ${formatMoney({ amount: Math.round(priceFrom.amount), currency: priceFrom.currency })}.`,
    );
  return texts;
}

function unitQuestions(
  needs: PurchaseNeeds,
  facts: ProjectFacts,
): ProjectQuestion[] {
  const { bedrooms, areaM2 } = needs;
  const questions: ProjectQuestion[] = [];
  if (bedrooms && !(facts.bedrooms && facts.bedrooms.min >= bedrooms.min))
    questions.push({
      key: "bedrooms",
      label: `Precio de una unidad de ${bedrooms.min} ${bedroomNoun(bedrooms.min)}`,
      text: "¿Cuánto cuesta la más barata?",
      must: bedrooms.priority === "must",
    });
  if (areaM2 && !(facts.areaM2 && facts.areaM2.min >= areaM2.min))
    questions.push({
      key: "areaM2",
      label: `Precio de una unidad de ${areaM2.min} m²`,
      text: "¿Cuánto cuesta la más barata?",
      must: areaM2.priority === "must",
    });
  return questions;
}

export function questionsFor(
  needs: PurchaseNeeds | undefined,
  facts: ProjectFacts,
): ProjectQuestion[] {
  const price: ProjectQuestion[] =
    facts.priceFrom?.currency == null
      ? [
          {
            key: "price",
            label: facts.priceFrom ? "Moneda del precio" : "Precio desde",
            text: facts.priceFrom
              ? "¿Es en soles o en dólares?"
              : "¿Desde cuánto cuesta?",
            must: needs?.budget.priority === "must",
          },
        ]
      : [];
  const near: ProjectQuestion[] = needs?.near
    ? [
        {
          key: "near",
          label: needLabels.near,
          text: `¿Queda cerca ${ofPlace(needs.near)}?`,
          must: needs.near.priority === "must",
        },
      ]
    : [];
  const asked = features
    .filter((feature) => feature === "parking" || needs?.[feature])
    .map((feature) => ({
      key: feature,
      label: featureLabels[feature],
      text: featureQuestions[feature],
      must: needs?.[feature]?.priority === "must",
    }));
  const units = needs ? unitQuestions(needs, facts) : [];
  return [...price, ...near, ...units, ...asked].toSorted(
    (a, b) => Number(b.must) - Number(a.must),
  );
}

export function questionText({ label, text, must }: ProjectQuestion) {
  return {
    label: `${label}${must ? " (obligatorio)" : ""}:`,
    text: `${notStated}. ${text}`,
  };
}

/** Projects are listed apart, cheapest first; they are never ranked with homes. */
export function matchProjects({
  needs,
  projects,
  districts,
  rate,
  now = new Date(),
}: {
  needs: PurchaseNeeds;
  projects: ProjectHome[];
  districts: District[];
  rate: ExchangeRate | null;
  now?: Date;
}): ProjectList {
  const findDistrict = districtFinder(districts);
  const officialName = officialNamer(districts);
  const { currency } = needs.budget;
  const searchable = needs.near && !needs.districts ? [] : projects;
  const matches = searchable
    .flatMap((project): ProjectMatch[] => {
      const district =
        project.facts.district === null
          ? null
          : officialName(project.facts.district);
      const facts = { ...project.facts, district };
      const published = facts.priceFrom;
      const amount = published && convertMoney(published, currency, rate);
      const priceFrom = amount === null ? null : { amount, currency };
      if (isLeftOut(needs, facts, priceFrom, findDistrict)) return [];
      return [
        {
          project: { ...project, facts },
          priceFrom,
          unconfirmed: isSaleUnconfirmed(project.lastSeenAt, now),
          fit: fitText(needs, facts, priceFrom),
          known: knownTexts(needs, facts, priceFrom, findDistrict),
          questions: questionsFor(needs, facts),
        },
      ];
    })
    .toSorted(
      (a, b) =>
        (a.priceFrom?.amount ?? Number.MAX_VALUE) -
        (b.priceFrom?.amount ?? Number.MAX_VALUE),
    )
    .slice(0, matchConfig.maxProjects);
  const converts = matches.some(({ project }) => {
    const published = project.facts.priceFrom?.currency;
    return Boolean(published && published !== currency);
  });
  return {
    rate: converts ? (rate ?? "unavailable") : "not_needed",
    matches,
  };
}
