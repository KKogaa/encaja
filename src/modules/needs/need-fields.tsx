"use client";

import type { ComponentProps, ReactNode } from "react";
import { FieldError, Hint, Input, Select, invalid } from "@/components/field";
import { Segmented } from "@/components/segmented";
import type { DistrictsState } from "@/modules/districts/use-districts";
import { DistrictPicker } from "./district-picker";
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
  askedKindSchema,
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
    <Segmented
      legend="¿Qué operación buscas?"
      name="operation"
      options={operationSchema.options.map((operation) => ({
        value: operation,
        label: operationLabels[operation],
      }))}
      value={value}
      onChange={(next) => onChange(operationSchema.parse(next))}
    />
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
    // "Depa entero" stays on one line on a phone.
    <div className="[&_label]:px-1">
      <Segmented
        legend="Qué buscas"
        name="homeKind"
        options={kindChoices}
        value={value}
        onChange={(next) => onChange(askedKindSchema.parse(next))}
      />
    </div>
  );
}

type Choice = Priority | "";

const choiceLabels: Record<Choice, string> = {
  "": "No importa",
  nice: priorityLabels.nice,
  must: priorityLabels.must,
};

const asOption = (value: Choice) => ({ value, label: choiceLabels[value] });
const optionalChoices = (["", "nice", "must"] as const).map(asOption);
const requiredChoices = (["nice", "must"] as const).map(asOption);

/** The name of a need, with its importance below it, or at its right on desktop. */
function Importance({
  name,
  label,
  selected,
  required = false,
  light = false,
}: {
  name: string;
  label: string;
  selected: Choice;
  required?: boolean;
  light?: boolean;
}) {
  return (
    <div className="space-y-2.5 md:flex md:items-center md:justify-between md:gap-4 md:space-y-0">
      <p aria-hidden className={light ? "" : "font-bold"}>
        {label}
      </p>
      <div
        className={`[&_legend]:sr-only ${required ? "md:w-63.25" : "md:w-95"}`}
      >
        <Segmented
          legend={label}
          name={name}
          options={required ? requiredChoices : optionalChoices}
          defaultValue={selected}
        />
      </div>
    </div>
  );
}

function NeedRow({
  children,
  ...importance
}: ComponentProps<typeof Importance> & { children?: ReactNode }) {
  return (
    <div className="space-y-2.5 py-4 last:pb-0">
      <Importance {...importance} />
      {children}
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
    note: "Al mes, con mantenimiento.",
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
      <div className="flex gap-2.5">
        <Select
          name="currency"
          aria-label="Moneda"
          defaultValue={budget?.currency ?? texts.currency}
          className="w-23"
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
          className="w-45 min-w-0"
          {...invalid("budget-error", error)}
        />
      </div>
      <FieldError id="budget-error" error={error} />
      <Hint>{texts.note}</Hint>
    </NeedRow>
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
      <DistrictPicker
        state={state}
        selected={districts?.slugs ?? []}
        error={error}
      />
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
        className="block w-28"
        {...invalid(`${name}-error`, error)}
      />
      <FieldError id={`${name}-error`} error={error} />
      {hint && <Hint>{hint}</Hint>}
    </NeedRow>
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
        <div
          role="group"
          aria-label={equipmentLabel}
          className="space-y-2.5 py-4 last:pb-0"
        >
          <p className="font-bold">{equipmentLabel}</p>
          {equipment.map((thing) => (
            <Importance key={thing} {...field(thing)} light />
          ))}
        </div>
      )}
    </>
  );
}
