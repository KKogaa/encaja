import { withKind } from "./home-kind";
import { features } from "./labels";
import { askedKindSchema, needsSchema, type Needs } from "./schema";

export type NeedsFormResult =
  { ok: true; needs: Needs } | { ok: false; errors: FieldErrors };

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

function statedFeatures(form: FormData) {
  return Object.fromEntries(
    features
      .filter((feature) => text(form, feature))
      .map((feature) => [feature, { priority: form.get(feature) }]),
  );
}

function errorFor(form: FormData, field: CheckedField): string {
  const missing = !text(form, field);
  return messages[field][missing ? "missing" : "invalid"];
}

export function readNeedsForm(form: FormData): NeedsFormResult {
  const kindParsed = askedKindSchema.safeParse(form.get("homeKind"));
  const homeKind = kindParsed.success ? kindParsed.data : "whole_home";
  const bedrooms = homeKind === "room" ? undefined : minimum(form, "bedrooms");
  const areaM2 = homeKind === "room" ? undefined : minimum(form, "areaM2");
  const parsed = needsSchema.safeParse({
    budget: {
      maxMonthly: wholeNumber(text(form, "budget")),
      currency: form.get("currency"),
      priority: form.get("budgetPriority"),
    },
    districts: {
      slugs: form.getAll("districts"),
      priority: form.get("districtsPriority"),
    },
    ...(bedrooms && { bedrooms }),
    ...(areaM2 && { areaM2 }),
    ...statedFeatures(form),
  });
  if (parsed.success)
    return { ok: true, needs: withKind(parsed.data, homeKind) };

  const fields = new Set(
    parsed.error.issues.map((issue) => issue.path[0] as CheckedField),
  );
  return {
    ok: false,
    errors: Object.fromEntries(
      [...fields].map((field) => [field, errorFor(form, field)]),
    ),
  };
}
