import { formatMoney, notStated } from "@/modules/listings/fact-rows";
import type { Facts } from "@/modules/listings/schema";
import {
  byAppliance,
  featureNoun,
  isEquipment,
  nounList,
  type Feature,
} from "@/modules/needs/labels";
import type { Needs } from "@/modules/needs/schema";
import { needLabels } from "./labels";
import { nearText, positionNotStated } from "./nearness";
import type {
  Check,
  Claim,
  Explanation,
  HomeDistance,
  Importance,
  Match,
  MonthlyCost,
  NeedKey,
} from "./schema";

type Subject = {
  needs: Needs;
  facts: Facts;
  cost: MonthlyCost;
  distance?: HomeDistance;
};

function budgetText({ needs, cost }: Subject): string | null {
  if (cost.status === "unknown") return null;
  const { maxMonthly, currency } = needs.budget;
  const difference = maxMonthly - Math.round(cost.amount);
  const gap = formatMoney({ amount: Math.abs(difference), currency });
  if (difference > 0) return `Cuesta ${gap} menos que tu máximo`;
  if (cost.amount <= maxMonthly) return "Cuesta justo tu máximo";
  const extra = difference === 0 ? "un poco" : gap;
  return cost.status === "complete"
    ? `Cuesta ${extra} más que tu máximo`
    : `Cuesta ${extra} más que tu máximo, sin contar mantenimiento`;
}

function bedroomsText({ needs, facts }: Subject): string | null {
  if (facts.bedrooms === null || !needs.bedrooms) return null;
  const asked = `(pediste ${needs.bedrooms.min} o más)`;
  if (facts.bedrooms === 0) return `Es monoambiente ${asked}`;
  const noun = facts.bedrooms === 1 ? "dormitorio" : "dormitorios";
  return `Tiene ${facts.bedrooms} ${noun} ${asked}`;
}

function areaText({ needs, facts }: Subject): string | null {
  if (facts.areaM2 === null || !needs.areaM2) return null;
  const area = facts.areaM2.toLocaleString("es-PE");
  return `Tiene ${area} m² (pediste ${needs.areaM2.min} o más)`;
}

function districtText({ needs, facts }: Subject, met: boolean): string | null {
  if (facts.district === null || !needs.districts) return null;
  if (needs.districts.slugs.length === 1)
    return met ? "Está en el distrito que pediste" : "Está en otro distrito";
  return met
    ? "Está en uno de los distritos que pediste"
    : "Está fuera de los distritos que pediste";
}

function distanceText(
  { needs: { near }, distance }: Subject,
  met: boolean,
): string | null {
  return near && distance ? nearText(near, distance, met) : null;
}

const featureTexts: Record<Feature, { yes: string; no: string }> = {
  balcony: { yes: "Tiene balcón", no: "No tiene balcón" },
  parking: { yes: "Tiene estacionamiento", no: "No tiene estacionamiento" },
  petsAllowed: { yes: "Acepta mascotas", no: "No acepta mascotas" },
  furnished: { yes: "Está amoblado", no: "No está amoblado" },
  ...byAppliance((noun) => ({ yes: `Tiene ${noun}`, no: `No tiene ${noun}` })),
};

const listFormat = new Intl.ListFormat("es-PE", { type: "conjunction" });

function featureText({ facts }: Subject, feature: Feature): string | null {
  if (facts[feature] === null) return null;
  return featureTexts[feature][facts[feature] ? "yes" : "no"];
}

function factText({ need, outcome }: Check, subject: Subject): string | null {
  switch (need) {
    case "budget":
      return budgetText(subject);
    case "districts":
      return districtText(subject, outcome === "met");
    case "near":
      return distanceText(subject, outcome === "met");
    case "bedrooms":
      return bedroomsText(subject);
    case "areaM2":
      return areaText(subject);
    default:
      return featureText(subject, need);
  }
}

export function missingFromCost({ rent, maintenance }: Facts): string {
  if (rent === null) return `alquiler ${notStated}`;
  if (rent.currency === null) return "moneda del alquiler no indicada";
  if (maintenance === null) return `mantenimiento ${notStated}`;
  if (maintenance !== "included" && maintenance.currency === null)
    return "moneda del mantenimiento no indicada";
  return "falta el tipo de cambio";
}

function missingText(need: NeedKey, facts: Facts): string {
  if (need === "budget") return missingFromCost(facts);
  return need === "near" ? positionNotStated : notStated;
}

function unfactText({ need, priority }: Check, facts: Facts): string {
  const missing = missingText(need, facts);
  const label = needLabels[need];
  return priority === "must"
    ? `${label} (obligatorio): ${missing}`
    : `${label}: ${missing}`;
}

function groupText(group: Check[], outcome: Check["outcome"]): string {
  const things = group.map(({ need }) => need).filter(isEquipment);
  if (outcome === "unknown")
    return `${nounList(things.map(featureNoun))}: ${notStated}`;
  const nouns = things
    .filter((thing) => thing !== "furnished")
    .map(featureNoun);
  const furnished = things.includes("furnished");
  if (outcome === "met")
    return `${furnished ? "Está amoblado, con" : "Tiene"} ${listFormat.format(nouns)}`;
  return `${furnished ? "No está amoblado ni" : "No"} tiene ${nouns.join(" ni ")}`;
}

function sharesSentence({ need, priority, outcome }: Check): boolean {
  return isEquipment(need) && !(outcome === "unknown" && priority === "must");
}

export function explainMatch({
  needs,
  facts,
  cost,
  checks,
  distance,
}: Subject & { checks: Check[] }): Explanation {
  function claim(check: Check): Claim[] {
    const { need, priority, outcome } = check;
    const text =
      outcome === "unknown"
        ? unfactText(check, facts)
        : factText(check, { needs, facts, cost, distance });
    return text ? [{ need, priority, text }] : [];
  }
  function claims(outcome: Check["outcome"]): Claim[] {
    const found = checks.filter((check) => check.outcome === outcome);
    const group = found.filter(sharesSentence);
    const [first, ...rest] = group;
    if (!first || rest.length === 0) return found.flatMap(claim);
    return [
      ...found.filter((check) => !group.includes(check)).flatMap(claim),
      {
        need: first.need,
        priority: group.some(({ priority }) => priority === "must")
          ? "must"
          : "nice",
        text: groupText(group, outcome),
        alsoAbout: rest.map(({ need }) => need),
      },
    ];
  }
  const unknowns = claims("unknown");
  return {
    unknowns: [
      ...unknowns.filter(({ priority }) => priority === "must"),
      ...unknowns.filter(({ priority }) => priority === "nice"),
    ],
    tradeoffs: claims("broken"),
    reasons: claims("met"),
  };
}

function inOrder(claims: Claim[], order: NeedKey[]): Claim[] {
  function place({ need, alsoAbout = [] }: Claim): number {
    const position = order.findIndex(
      (listed) => listed === need || alsoAbout.includes(listed),
    );
    return position === -1 ? order.length : position;
  }
  return claims.toSorted((a, b) => place(a) - place(b));
}

export function byImportance(
  explanation: Match["explanation"],
  importance: Importance | undefined,
): Explanation {
  if (!importance) return explanation;
  return {
    unknowns: explanation.unknowns,
    tradeoffs: inOrder(explanation.tradeoffs, importance.tradeoffs),
    reasons: inOrder(explanation.reasons, importance.reasons),
  };
}
