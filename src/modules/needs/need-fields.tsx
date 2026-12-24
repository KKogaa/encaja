import { CheckRow, Input, Select } from "@/components/field";
import { ErrorNotice } from "@/components/notice";
import type { ReactNode } from "react";
import type { DistrictsState } from "@/modules/districts/use-districts";
import {
  currencyLabels,
  featureLabels,
  features,
  priorityLabels,
} from "./labels";
import type { Needs, Priority } from "./schema";

const columns =
  "grid grid-cols-[minmax(0,1fr)_4.25rem_4.25rem_4.25rem] items-center gap-y-2";

type Choice = Priority | "";

const choiceLabels: Record<Choice, string> = {
  "": "No importa",
  nice: priorityLabels.nice,
  must: priorityLabels.must,
};

const choices: Choice[] = ["", "nice", "must"];

export function ColumnHeadings() {
  return (
    <div aria-hidden className={`${columns} text-center text-xs`}>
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
      <span className="font-bold">{label}</span>
      {choices.map((choice) =>
        required && !choice ? (
          <span key={choice} />
        ) : (
          <label
            key={choice}
            className="flex min-h-11 cursor-pointer items-center justify-center"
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

export function BudgetField({ budget }: { budget?: Needs["budget"] }) {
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
        />
        <span className="text-sm text-muted">al mes, con mantenimiento</span>
      </div>
    </NeedRow>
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
  if (state.status === "error")
    return (
      <ErrorNotice>No cargaron los distritos. Recarga la página.</ErrorNotice>
    );
  return (
    <div className="flex flex-wrap gap-x-4">
      {state.districts.map(({ slug, name }) => (
        <CheckRow
          key={slug}
          name="districts"
          value={slug}
          defaultChecked={selected.includes(slug)}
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
}: {
  state: DistrictsState;
  districts?: Needs["districts"];
}) {
  return (
    <NeedRow
      name="districtsPriority"
      label="Distrito"
      selected={districts?.priority ?? "must"}
      required
    >
      <DistrictChoices state={state} selected={districts?.slugs ?? []} />
    </NeedRow>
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
      />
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
