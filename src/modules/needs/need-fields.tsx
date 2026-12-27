"use client";

import { useState, type ReactNode } from "react";
import {
  CheckRow,
  FieldError,
  Hint,
  Input,
  Select,
  invalid,
} from "@/components/field";
import { ErrorNotice } from "@/components/notice";
import { matchesDistrict } from "@/modules/districts/find-district";
import type { DistrictsState } from "@/modules/districts/use-districts";
import {
  currencyLabels,
  equipment,
  equipmentLabel,
  featureLabels,
  features,
  isEquipment,
  operationLabels,
  priorityLabels,
  type Feature,
} from "./labels";
import type { DraftNeeds } from "./reading";
import {
  operationSchema,
  type AskedKind,
  type Currency,
  type Needs,
  type Operation,
  type Priority,
} from "./schema";

const kindChoices: { value: AskedKind; label: string }[] = [
  { value: "whole_home", label: "Depa entero" },
  { value: "room", label: "Habitación" },
  { value: "either", label: "Cualquiera" },
];

export function OperationField({
  value,
  onChange,
}: {
  value: Operation;
  onChange: (operation: Operation) => void;
}) {
  return (
    <fieldset className="pb-2">
      <legend className="float-left font-bold">¿Qué operación buscas?</legend>
      <div className="clear-both flex flex-wrap gap-x-4 md:gap-x-7">
        {operationSchema.options.map((operation) => (
          <label
            key={operation}
            className="flex min-h-12 cursor-pointer items-center gap-3"
          >
            <input
              type="radio"
              name="operation"
              value={operation}
              checked={value === operation}
              onChange={() => onChange(operation)}
              className="size-5 shrink-0"
            />
            <span>{operationLabels[operation]}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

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

const rowColumns =
  "grid grid-cols-[minmax(0,1fr)_repeat(3,4.25rem)] items-center";
const columns = `${rowColumns} gap-y-2`;

type Choice = Priority | "";

const choiceLabels: Record<Choice, string> = {
  "": "No importa",
  nice: priorityLabels.nice,
  must: priorityLabels.must,
};

const choices: Choice[] = ["", "nice", "must"];

export function ColumnHeadings({ title }: { title?: string }) {
  return (
    <div aria-hidden className={`${columns} text-center text-sm`}>
      <span className="text-left text-base font-bold">{title}</span>
      {choices.map((choice) => (
        <span key={choice}>{choiceLabels[choice]}</span>
      ))}
    </div>
  );
}

function ChoiceRadio({
  name,
  label,
  choice,
  selected,
  className,
}: {
  name: string;
  label: string;
  choice: Choice;
  selected: Choice;
  className: string;
}) {
  return (
    <label
      className={`flex min-h-12 cursor-pointer items-center justify-center ${className}`}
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
          <ChoiceRadio
            key={choice}
            name={name}
            label={label}
            choice={choice}
            selected={selected}
            className={choice ? "" : "max-[390px]:col-start-2"}
          />
        ),
      )}
      {children && <div className="col-span-full">{children}</div>}
    </div>
  );
}

const budgetTexts: Record<
  Operation,
  { label: string; input: string; note: string; currency: Currency }
> = {
  rent: {
    label: "Presupuesto",
    input: "Presupuesto máximo",
    note: "al mes, con mantenimiento",
    currency: "PEN",
  },
  buy: {
    label: "Precio total máximo",
    input: "Precio total máximo",
    note: "Precio de venta total. La alcabala y los gastos notariales son aparte.",
    currency: "USD",
  },
};

export function BudgetField({
  operation,
  budget,
  error,
}: {
  operation: Operation;
  budget?: { amount: number; currency: Currency; priority: Priority };
  error?: string;
}) {
  const texts = budgetTexts[operation];
  return (
    <NeedRow
      name="budgetPriority"
      label={texts.label}
      selected={budget?.priority ?? "must"}
      required
    >
      <div className="flex flex-wrap items-center gap-2">
        <Select
          name="currency"
          aria-label="Moneda"
          defaultValue={budget?.currency ?? texts.currency}
        >
          {Object.entries(currencyLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
        <Input
          name="budget"
          aria-label={texts.input}
          inputMode="numeric"
          defaultValue={budget?.amount}
          className="w-28"
          {...invalid("budget-error", error)}
        />
        <span className="text-sm text-muted">{texts.note}</span>
      </div>
      <FieldError id="budget-error" error={error} />
    </NeedRow>
  );
}

const searchableThreshold = 8;

function DistrictChoices({
  state,
  selected,
  error,
}: {
  state: DistrictsState;
  selected: string[];
  error?: string;
}) {
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState(() => new Set(selected));

  if (state.status === "loading")
    return <p role="status">Cargando distritos…</p>;
  if (state.status === "error")
    return (
      <ErrorNotice>No cargaron los distritos. Recarga la página.</ErrorNotice>
    );

  const searchable = state.districts.length > searchableThreshold;
  const visible = state.districts.filter(
    (district) =>
      !searchable ||
      chosen.has(district.slug) ||
      matchesDistrict(district, query),
  );
  const chosenNames = state.districts
    .filter(({ slug }) => chosen.has(slug))
    .map(({ name }) => name);
  const toggle = (slug: string, checked: boolean) => {
    setChosen((prev) => {
      const next = new Set(prev);
      if (checked) next.add(slug);
      else next.delete(slug);
      return next;
    });
  };

  return (
    <div className="space-y-2">
      {searchable && (
        <>
          <Input
            type="search"
            aria-label="Buscar distrito"
            placeholder="Buscar distrito (ej. San Borja)"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="w-full"
          />
          {chosenNames.length > 0 && (
            <Hint>
              Elegidos ({chosenNames.length}):{" "}
              <strong className="text-foreground">
                {chosenNames.join(", ")}
              </strong>
            </Hint>
          )}
        </>
      )}
      <div
        className={`${
          searchable
            ? "grid max-h-60 grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-x-4 overflow-y-auto border-t border-line"
            : "flex flex-wrap gap-x-4"
        } ${error ? "rounded-control border-2 border-danger px-3" : ""}`}
      >
        {state.districts.map((district) => {
          const { slug, name } = district;
          const hidden =
            searchable &&
            !chosen.has(slug) &&
            !matchesDistrict(district, query);
          return (
            <div key={slug} className={hidden ? "hidden" : undefined}>
              <CheckRow
                name="districts"
                value={slug}
                checked={chosen.has(slug)}
                onChange={(event) => toggle(slug, event.target.checked)}
                {...invalid("districts-error", error)}
              >
                {name}
              </CheckRow>
            </div>
          );
        })}
        {searchable && visible.length === 0 && (
          <Hint className="col-span-full py-3">
            Ningún distrito coincide con «{query.trim()}».
          </Hint>
        )}
      </div>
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

function EquipmentRow({
  name,
  label,
  selected,
}: {
  name: string;
  label: string;
  selected: Choice;
}) {
  return (
    <div role="group" aria-label={label} className={rowColumns}>
      <span className="max-[374px]:col-span-full">{label}</span>
      {choices.map((choice) => (
        <ChoiceRadio
          key={choice}
          name={name}
          label={label}
          choice={choice}
          selected={selected}
          className={choice ? "" : "max-[374px]:col-start-2"}
        />
      ))}
    </div>
  );
}

export function FeatureFields({
  operation,
  needs: draft,
}: {
  operation: Operation;
  needs?: DraftNeeds;
}) {
  const needs = draft as Partial<Needs> | undefined;
  const field = (feature: Feature) => ({
    name: feature,
    label: featureLabels[feature],
    selected: needs?.[feature]?.priority ?? ("" as const),
  });
  return (
    <>
      {features
        .filter((feature) => !isEquipment(feature))
        .map((feature) => (
          <NeedRow key={feature} {...field(feature)} />
        ))}
      {operation === "rent" && (
        <div role="group" aria-label={equipmentLabel} className="py-3">
          <ColumnHeadings title={equipmentLabel} />
          {equipment.map((thing) => (
            <EquipmentRow key={thing} {...field(thing)} />
          ))}
        </div>
      )}
    </>
  );
}
