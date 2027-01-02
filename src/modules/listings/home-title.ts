import { comparable } from "@/modules/districts/find-district";
import { isRoom } from "./home-kind";
import type { SaleFacts } from "./sale-facts";
import type { Facts } from "./schema";

const nbsp = "\u00a0";
const homeTitleConfig = {
  maxStreetLength: 48,
};
const noDistrict = "Distrito no indicado";

const streetTypes: Record<string, string> = {
  av: "Av.",
  avenida: "Av.",
  jr: "Jr.",
  jiron: "Jr.",
  ca: "Calle",
  cal: "Calle",
  calle: "Calle",
  pj: "Pasaje",
  pje: "Pasaje",
  pasaje: "Pasaje",
  mal: "Malecón",
  malecon: "Malecón",
};

const smallWords = new Set(["de", "del", "la", "las", "los", "el", "y", "e"]);

const blockPrefix =
  /^(?:alt(?:ura)?\.?\s+(?:cdra|cuadra)\.?\s+(\d+)\s+de\s+)(.+)$/i;
const blockSuffix = /(?:\s*,\s*|\s+)(?:cdra|cuadra)\.?\s*(\d+)\b/i;
const cutAt =
  /[,;(]|\s+-\s+|\b(?:ref\.?|dpto\.?|depto\.?|int\.?|piso|of\.?)(?=\s|$|\d|[.,;:])/i;
const numberWord = /(?<=^|\s)(?:nro\.?|n[°º])(?=\s|$|\d)/gi;
const unusableStart =
  /^(?:cerca|frente|espalda|al|altura|entre|esquina|zona|ref)\b/i;

function formatWord(word: string, keepSmall: boolean): string {
  if (/\d/.test(word)) return word.toUpperCase();
  const isAllUpper = word === word.toUpperCase();
  const isAllLower = word === word.toLowerCase();
  if (!isAllUpper && !isAllLower) return word;
  const lower = word.toLowerCase();
  if (keepSmall && smallWords.has(lower)) return lower;
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

export function tidyStreet(
  address: string | null | undefined,
  district: string | null,
): string | null {
  if (!address) return null;
  let text = address.replace(/\s+/g, " ").trim();
  const matchedBlock = text.match(blockPrefix);
  let block = matchedBlock?.[1];
  if (matchedBlock?.[2]) text = matchedBlock[2].trim();

  if (!block) {
    const trailingBlock = text.match(blockSuffix);
    if (trailingBlock?.[1] && trailingBlock.index !== undefined) {
      block = trailingBlock[1];
      text = text.slice(0, trailingBlock.index).trim();
    }
  }

  const cut = text.match(cutAt);
  if (cut?.index !== undefined) text = text.slice(0, cut.index).trim();

  text = text
    .replace(numberWord, " ")
    .replace(/[.,;:\s]+$/, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!text) return null;
  if (!block && unusableStart.test(text)) return null;
  if (!/\p{L}{3}/u.test(text) || /\d{6}/.test(text)) return null;
  if (district !== null && comparable(text) === comparable(district))
    return null;

  const words = text.split(" ");
  const typeKey = comparable((words[0] ?? "").replace(/\.$/, ""));
  const streetType = streetTypes[typeKey];
  const firstNameIndex = streetType === undefined ? 0 : 1;
  const formatted = words
    .map((word, index) => {
      if (index === 0 && streetType !== undefined) return streetType;
      return formatWord(word, index > firstNameIndex);
    })
    .join(" ");

  const tidied = block ? `${formatted}, cuadra ${block}` : formatted;
  if (tidied.length > homeTitleConfig.maxStreetLength) return null;
  if (district !== null && comparable(tidied) === comparable(district))
    return null;
  return tidied;
}

export type HomeHeading = {
  title: string;
  line: string | null;
  short: string;
  shortBelow: string;
  from: "street" | "size" | "fallback";
};

type HomeTitleInput = {
  kindLabel: string;
  fallbackKind: string;
  district: string | null;
  address?: string | null;
  bedrooms: number | null;
  areaM2: number | null;
  areaSuffix?: string;
  unclearKind?: boolean;
};

function formatAreaM2(areaM2: number): string {
  return `${areaM2.toLocaleString("es-PE")}${nbsp}m²`;
}

function bedroomsLong(bedrooms: number | null): string | null {
  if (bedrooms === null) return null;
  if (bedrooms === 0) return "monoambiente";
  return bedrooms === 1
    ? `1${nbsp}dormitorio`
    : `${bedrooms}${nbsp}dormitorios`;
}

function bedroomsShort(bedrooms: number | null): string | null {
  if (bedrooms === null) return null;
  if (bedrooms === 0) return "Monoambiente";
  return `${bedrooms}${nbsp}dorm.`;
}

function kindWithDistrict(kind: string, district: string | null): string {
  return district ? `${kind} en ${district}` : `${kind}, distrito no indicado`;
}

function formatSizeTitle({
  kindLabel,
  bedrooms,
  areaWithSuffix,
  sizeParts,
  unclearKind,
}: {
  kindLabel: string;
  bedrooms: number | null;
  areaWithSuffix: string | null;
  sizeParts: string[];
  unclearKind: boolean;
}): string {
  if (bedrooms === 0 && !unclearKind)
    return areaWithSuffix
      ? `Monoambiente de ${areaWithSuffix}`
      : "Monoambiente";
  if (unclearKind) return [kindLabel, ...sizeParts].join(", ");
  return `${kindLabel} de ${sizeParts.join(", ")}`;
}

export function describeHome({
  kindLabel,
  fallbackKind,
  district,
  address,
  bedrooms,
  areaM2,
  areaSuffix,
  unclearKind = false,
}: HomeTitleInput): HomeHeading {
  const area = areaM2 === null ? null : formatAreaM2(areaM2);
  const areaWithSuffix = area && areaSuffix ? `${area} ${areaSuffix}` : area;
  const place = district ?? noDistrict;
  const street = tidyStreet(address, district);

  if (street) {
    return {
      title: `${kindLabel} en ${street}`,
      line: [place, bedroomsLong(bedrooms), areaWithSuffix]
        .filter(Boolean)
        .join(" · "),
      short: street,
      shortBelow: kindWithDistrict(kindLabel, district),
      from: "street",
    };
  }

  const hasSize = bedrooms !== null || areaWithSuffix !== null;
  if (hasSize) {
    const sizeParts = [bedroomsLong(bedrooms), areaWithSuffix].filter(
      (part): part is string => part !== null,
    );
    const shortParts = [bedroomsShort(bedrooms), area].filter(Boolean);
    const title = formatSizeTitle({
      kindLabel,
      bedrooms,
      areaWithSuffix,
      sizeParts,
      unclearKind,
    });
    return {
      title,
      line: place,
      short: shortParts.join(", "),
      shortBelow: kindWithDistrict(kindLabel, district),
      from: "size",
    };
  }

  return {
    title: kindWithDistrict(fallbackKind, district),
    line: null,
    short: fallbackKind,
    shortBelow: place,
    from: "fallback",
  };
}

const rentalKinds: Record<
  NonNullable<Facts["homeKind"]>,
  { kindLabel: string; fallbackKind: string; unclear?: boolean }
> = {
  whole_home: { kindLabel: "Depa", fallbackKind: "Depa entero" },
  private_room: {
    kindLabel: "Habitación privada",
    fallbackKind: "Habitación privada",
  },
  shared_room: {
    kindLabel: "Habitación compartida",
    fallbackKind: "Habitación compartida",
  },
  shared_unclear: {
    kindLabel: "Tipo por confirmar",
    fallbackKind: "Tipo por confirmar",
    unclear: true,
  },
};

export function rentalHeading(
  facts: Pick<Facts, "homeKind" | "district" | "bedrooms" | "areaM2">,
  address?: string | null,
): HomeHeading {
  const kind = facts.homeKind
    ? rentalKinds[facts.homeKind]
    : rentalKinds.shared_unclear;
  return describeHome({
    kindLabel: kind.kindLabel,
    fallbackKind: kind.fallbackKind,
    district: facts.district,
    address,
    bedrooms: isRoom(facts.homeKind) ? null : facts.bedrooms,
    areaM2: facts.areaM2,
    unclearKind: kind.unclear,
  });
}

const saleKinds: Record<NonNullable<SaleFacts["propertyType"]>, string> = {
  apartment: "Depa",
  house: "Casa",
};

export function saleHeading(
  facts: Pick<
    SaleFacts,
    | "propertyType"
    | "district"
    | "bedrooms"
    | "areaM2"
    | "builtAreaM2"
    | "address"
  >,
  options?: { includeStreet?: boolean },
): HomeHeading {
  const kindLabel = facts.propertyType
    ? saleKinds[facts.propertyType]
    : "Tipo por confirmar";
  const useTotal = facts.areaM2 !== null;
  const areaM2 = useTotal ? facts.areaM2 : facts.builtAreaM2;
  const areaSuffix =
    areaM2 === null ? undefined : useTotal ? "totales" : "construidos";
  return describeHome({
    kindLabel,
    fallbackKind: kindLabel,
    district: facts.district,
    address: options?.includeStreet === false ? null : facts.address,
    bedrooms: facts.bedrooms,
    areaM2,
    areaSuffix,
    unclearKind: facts.propertyType === null,
  });
}

export function unsaidDistrict(
  heading: HomeHeading,
  district: string | null,
): string | null {
  return heading.from === "fallback" ? null : (district ?? noDistrict);
}

export function withDistrictAndPrice(
  heading: HomeHeading,
  district: string | null,
  price: string,
): string {
  return [heading.title, unsaidDistrict(heading, district), price]
    .filter(Boolean)
    .join(" · ");
}

export function assistantHomeTitle(heading: HomeHeading): string {
  return heading.line ? `${heading.title}. ${heading.line}` : heading.title;
}
