import { features } from "./labels";
import { needsSchema, type Needs } from "./schema";

export type NeedsFormResult =
  { ok: true; needs: Needs } | { ok: false; errors: string[] };

const messages = {
  budget: {
    missing: "Falta tu presupuesto máximo.",
    invalid:
      "El presupuesto debe ser un número entero mayor que cero, sin comas ni puntos (por ejemplo, 2500).",
  },
  districts: {
    missing: "Falta el distrito: elige al menos uno.",
    invalid: "Elige al menos un distrito de la lista.",
  },
  bedrooms: {
    missing: "",
    invalid: "Los dormitorios deben ser un número entero mayor que cero.",
  },
  areaM2: {
    missing: "",
    invalid: "El área debe ser un número entero de m² mayor que cero.",
  },
};

type CheckedField = keyof typeof messages;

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
  const bedrooms = minimum(form, "bedrooms");
  const areaM2 = minimum(form, "areaM2");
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
  if (parsed.success) return { ok: true, needs: parsed.data };

  const fields = new Set(
    parsed.error.issues.map((issue) => issue.path[0] as CheckedField),
  );
  return {
    ok: false,
    errors: [...fields].map((field) => errorFor(form, field)),
  };
}
