import {
  CheckRow,
  FieldError,
  Hint,
  Input,
  Select,
  invalid,
} from "@/components/field";
import { ErrorNotice } from "@/components/notice";
import type { ReactNode } from "react";
import type { DistrictsState } from "@/modules/districts/use-districts";
import {
  currencyLabels,
  featureLabels,
  features,
  priorityLabels,
} from "./labels";
import type { AskedKind, Needs, Priority } from "./schema";

const kindChoices: { value: AskedKind; label: string }[] = [
  { value: "whole_home", label: "Depa entero" },
  { value: "room", label: "Habitación" },
  { value: "either", label: "Cualquiera" },
];

export function HomeKindField({
  value,
  onChange,
}: {
  value: AskedKind;
  onChange: (kind: AskedKind) => void;
}) {
  return (
    <fieldset className="pb-2">
      <legend className="float-left font-bold">Qué buscas</legend>
      <div className="clear-both flex flex-wrap gap-x-4 md:gap-x-7">
        {kindChoices.map((choice) => (
          <label
            key={choice.value}
            className="flex min-h-12 cursor-pointer items-center gap-3"
          >
            <input
              type="radio"
              name="homeKind"
              value={choice.value}
              checked={value === choice.value}
              onChange={() => onChange(choice.value)}
              className="size-5 shrink-0"
            />
            <span>{choice.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const columns =
  "grid grid-cols-[minmax(0,1fr)_repeat(3,4.25rem)] items-center gap-y-2";

type Choice = Priority | "";

const choiceLabels: Record<Choice, string> = {
  "": "No importa",
  nice: priorityLabels.nice,
  must: priorityLabels.must,
};

const choices: Choice[] = ["", "nice", "must"];

export function ColumnHeadings() {
  return (
    <div aria-hidden className={`${columns} text-center text-sm`}>
      <span />
      {choices.map((choice) => (
        <span key={choice}>{choiceLabels[choice]}</span>
      ))}
    </div>
  );
}

function NeedRow({
  name,
  label,
  selected,
  required = false,
  children,
}: {
  name: string;
  label: string;
  selected: Choice;
  required?: boolean;
  children?: ReactNode;
}) {
  return (
    <div role="group" aria-label={label} className={`${columns} py-3`}>
      <span
        className={`font-bold ${required ? "" : "max-[390px]:col-span-full"}`}
      >
        {label}
      </span>
      {choices.map((choice) =>
        required && !choice ? (
          <span key={choice} />
        ) : (
          <label
            key={choice}
            className={`flex min-h-12 cursor-pointer items-center justify-center ${choice ? "" : "max-[390px]:col-start-2"}`}
          >
            <input
              type="radio"
              name={name}
              value={choice}
              aria-label={`${label}: ${choiceLabels[choice]}`}
              defaultChecked={choice === selected}
              className="size-5"
            />
          </label>
        ),
      )}
      {children && <div className="col-span-full">{children}</div>}
    </div>
  );
}

export function BudgetField({
  budget,
  error,
}: {
  budget?: Needs["budget"];
  error?: string;
}) {
  return (
    <NeedRow
      name="budgetPriority"
      label="Presupuesto"
      selected={budget?.priority ?? "must"}
      required
    >
      <div className="flex flex-wrap items-center gap-2">
        <Select
          name="currency"
          aria-label="Moneda"
          defaultValue={budget?.currency ?? "PEN"}
        >
          {Object.entries(currencyLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
        <Input
          name="budget"
          aria-label="Presupuesto máximo"
          inputMode="numeric"
          defaultValue={budget?.maxMonthly}
          className="w-28"
          {...invalid("budget-error", error)}
        />
        <span className="text-sm text-muted">al mes, con mantenimiento</span>
      </div>
      <FieldError id="budget-error" error={error} />
    </NeedRow>
  );
}

function DistrictChoices({
  state,
  selected,
  error,
}: {
  state: DistrictsState;
  selected: string[];
  error?: string;
}) {
  if (state.status === "loading")
    return <p role="status">Cargando distritos…</p>;
  if (state.status === "error")
    return (
      <ErrorNotice>No cargaron los distritos. Recarga la página.</ErrorNotice>
    );
  return (
    <div
      className={`flex flex-wrap gap-x-4 ${error ? "rounded-control border-2 border-danger px-3" : ""}`}
    >
      {state.districts.map(({ slug, name }) => (
        <CheckRow
          key={slug}
          name="districts"
          value={slug}
          defaultChecked={selected.includes(slug)}
          {...invalid("districts-error", error)}
        >
          {name}
        </CheckRow>
      ))}
    </div>
  );
}

export function DistrictsField({
  state,
  districts,
  error,
}: {
  state: DistrictsState;
  districts?: Needs["districts"];
  error?: string;
}) {
  return (
    <NeedRow
      name="districtsPriority"
      label="Distrito"
      selected={districts?.priority ?? "must"}
      required
    >
      <DistrictChoices
        state={state}
        selected={districts?.slugs ?? []}
        error={error}
      />
      <FieldError id="districts-error" error={error} />
    </NeedRow>
  );
}

export function MinimumField({
  name,
  label,
  need,
  hint,
  error,
}: {
  name: "bedrooms" | "areaM2";
  label: string;
  need?: Needs["bedrooms"];
  hint?: string;
  error?: string;
}) {
  return (
    <NeedRow
      name={`${name}Priority`}
      label={label}
      selected={need?.priority ?? "must"}
      required
    >
      <Input
        name={name}
        aria-label={`${label}, mínimo`}
        placeholder="Mínimo"
        inputMode="numeric"
        defaultValue={need?.min}
        className="w-28"
        {...invalid(`${name}-error`, error)}
      />
      {hint && <Hint>{hint}</Hint>}
      <FieldError id={`${name}-error`} error={error} />
    </NeedRow>
  );
}

export function FeatureFields({ needs }: { needs?: Partial<Needs> }) {
  return features.map((feature) => (
    <NeedRow
      key={feature}
      name={feature}
      label={featureLabels[feature]}
      selected={needs?.[feature]?.priority ?? ""}
    />
  ));
}
