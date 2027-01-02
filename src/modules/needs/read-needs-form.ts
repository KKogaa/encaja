import { withKind } from "./home-kind";
import { features, isEquipment, type Feature } from "./labels";
import {
  askedKindSchema,
  needsSchema,
  purchaseNeedsSchema,
  type Near,
  type SearchNeeds,
} from "./schema";

export type NeedsFormResult =
  { ok: true; needs: SearchNeeds } | { ok: false; errors: FieldErrors };

const messages = {
  budget: {
    missing: "Falta el presupuesto.",
    invalid: "Presupuesto: solo números, por ejemplo 2500.",
  },
  districts: {
    missing: "Falta el distrito.",
    invalid: "Elige un distrito de la lista.",
  },
  bedrooms: { missing: "", invalid: "Dormitorios: un número mayor que cero." },
  areaM2: { missing: "", invalid: "Área: un número mayor que cero." },
};

const totalPriceMessages = {
  missing: "Falta el precio total máximo.",
  invalid: "Precio total: solo números, por ejemplo 150000.",
};

type CheckedField = keyof typeof messages;

export type FieldErrors = Partial<Record<CheckedField, string>>;

function text(form: FormData, name: string): string {
  return String(form.get(name) ?? "").trim();
}

function wholeNumber(value: string): number {
  return /^\d+$/.test(value) ? Number(value) : Number.NaN;
}

function minimum(form: FormData, name: "bedrooms" | "areaM2") {
  const value = text(form, name);
  if (!value) return undefined;
  return { min: wholeNumber(value), priority: form.get(`${name}Priority`) };
}

function statedFeatures(form: FormData, offered: Feature[]) {
  return Object.fromEntries(
    offered
      .filter((feature) => text(form, feature))
      .map((feature) => [feature, { priority: form.get(feature) }]),
  );
}

function errorFor(form: FormData, field: CheckedField): string {
  const missing = !text(form, field);
  const fieldMessages =
    field === "budget" && buys(form) ? totalPriceMessages : messages[field];
  return fieldMessages[missing ? "missing" : "invalid"];
}

function buys(form: FormData): boolean {
  return form.get("operation") === "buy";
}

function budgetOf(form: FormData, amount: "maxMonthly" | "maxTotal") {
  return {
    [amount]: wholeNumber(text(form, "budget")),
    currency: form.get("currency"),
    priority: form.get("budgetPriority"),
  };
}

function whereOf(form: FormData, savedNear: Near | undefined) {
  const slugs = form.getAll("districts");
  const districts = { slugs, priority: form.get("districtsPriority") };
  if (!savedNear) return { districts };
  return slugs.length > 0
    ? { districts, near: savedNear }
    : { near: savedNear };
}

function refused(form: FormData, paths: PropertyKey[][]): NeedsFormResult {
  const fields = new Set(paths.map((path) => path[0] as CheckedField));
  return {
    ok: false,
    errors: Object.fromEntries(
      [...fields].map((field) => [field, errorFor(form, field)]),
    ),
  };
}

function readPurchaseForm(
  form: FormData,
  savedNear: Near | undefined,
): NeedsFormResult {
  const bedrooms = minimum(form, "bedrooms");
  const areaM2 = minimum(form, "areaM2");
  const parsed = purchaseNeedsSchema.safeParse({
    operation: "buy",
    budget: budgetOf(form, "maxTotal"),
    ...whereOf(form, savedNear),
    ...(bedrooms && { bedrooms }),
    ...(areaM2 && { areaM2 }),
    ...statedFeatures(
      form,
      features.filter((feature) => !isEquipment(feature)),
    ),
  });
  if (parsed.success) return { ok: true, needs: parsed.data };
  return refused(
    form,
    parsed.error.issues.map((issue) => issue.path),
  );
}

export function readNeedsForm(
  form: FormData,
  savedNear?: Near,
): NeedsFormResult {
  if (buys(form)) return readPurchaseForm(form, savedNear);
  const kindParsed = askedKindSchema.safeParse(form.get("homeKind"));
  const homeKind = kindParsed.success ? kindParsed.data : "whole_home";
  const bedrooms = homeKind === "room" ? undefined : minimum(form, "bedrooms");
  const areaM2 = homeKind === "room" ? undefined : minimum(form, "areaM2");
  const parsed = needsSchema.safeParse({
    budget: budgetOf(form, "maxMonthly"),
    ...whereOf(form, savedNear),
    ...(bedrooms && { bedrooms }),
    ...(areaM2 && { areaM2 }),
    ...statedFeatures(form, features),
  });
  if (parsed.success)
    return { ok: true, needs: withKind(parsed.data, homeKind) };

  return refused(
    form,
    parsed.error.issues.map((issue) => issue.path),
  );
}
