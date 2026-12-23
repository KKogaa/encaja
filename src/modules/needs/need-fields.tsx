import type { DistrictsState } from "@/modules/districts/use-districts";
import {
  currencyLabels,
  featureLabels,
  features,
  priorityLabels,
} from "./labels";
import type { Needs, Priority } from "./schema";

const fieldClass = "rounded border border-current/30 bg-transparent px-2 py-1";

function Options({ labels }: { labels: Record<string, string> }) {
  return Object.entries(labels).map(([value, label]) => (
    <option key={value} value={value} className="text-black">
      {label}
    </option>
  ));
}

function PrioritySelect({
  name,
  need,
  priority = "must",
}: {
  name: string;
  need: string;
  priority?: Priority;
}) {
  return (
    <select
      name={name}
      aria-label={`Prioridad de ${need}`}
      defaultValue={priority}
      className={fieldClass}
    >
      <Options labels={priorityLabels} />
    </select>
  );
}

export function BudgetField({ budget }: { budget?: Needs["budget"] }) {
  return (
    <fieldset className="space-y-2">
      <legend className="font-medium">
        Presupuesto máximo al mes (alquiler y mantenimiento)
      </legend>
      <div className="flex flex-wrap gap-2">
        <input
          name="budget"
          aria-label="Presupuesto máximo"
          inputMode="numeric"
          defaultValue={budget?.maxMonthly}
          className={fieldClass}
        />
        <select
          name="currency"
          aria-label="Moneda"
          defaultValue={budget?.currency ?? "PEN"}
          className={fieldClass}
        >
          <Options labels={currencyLabels} />
        </select>
        <PrioritySelect
          name="budgetPriority"
          need="presupuesto"
          priority={budget?.priority}
        />
      </div>
    </fieldset>
  );
}

function DistrictChoices({
  state,
  selected,
}: {
  state: DistrictsState;
  selected: string[];
}) {
  if (state.status === "loading")
    return <p role="status">Cargando distritos…</p>;
  if (state.status === "error") {
    return (
      <p role="alert">
        No pudimos cargar los distritos. Recarga la página para reintentar.
      </p>
    );
  }
  return state.districts.map(({ slug, name }) => (
    <label key={slug} className="flex gap-2">
      <input
        type="checkbox"
        name="districts"
        value={slug}
        defaultChecked={selected.includes(slug)}
      />
      {name}
    </label>
  ));
}

export function DistrictsField({
  state,
  districts,
}: {
  state: DistrictsState;
  districts?: Needs["districts"];
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="font-medium">Distritos</legend>
      <DistrictChoices state={state} selected={districts?.slugs ?? []} />
      <PrioritySelect
        name="districtsPriority"
        need="distritos"
        priority={districts?.priority}
      />
    </fieldset>
  );
}

export function MinimumField({
  name,
  label,
  need,
}: {
  name: "bedrooms" | "areaM2";
  label: string;
  need?: Needs["bedrooms"];
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="flex flex-wrap items-center gap-2">
        {label}
        <input
          name={name}
          inputMode="numeric"
          defaultValue={need?.min}
          className={fieldClass}
        />
      </label>
      <PrioritySelect
        name={`${name}Priority`}
        need={label.toLowerCase()}
        priority={need?.priority}
      />
    </div>
  );
}

export function FeatureFields({ needs }: { needs?: Needs }) {
  return (
    <fieldset className="space-y-2">
      <legend className="font-medium">Características</legend>
      {features.map((feature) => (
        <label key={feature} className="flex justify-between gap-2">
          {featureLabels[feature]}
          <select
            name={feature}
            defaultValue={needs?.[feature]?.priority ?? ""}
            className={fieldClass}
          >
            <option value="" className="text-black">
              No importa
            </option>
            <Options labels={priorityLabels} />
          </select>
        </label>
      ))}
    </fieldset>
  );
}
