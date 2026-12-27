"use client";

import { Button } from "@/components/button";
import { Field, Hint, Input, Select, invalid } from "@/components/field";
import { ErrorNotice } from "@/components/notice";

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  currencyLabels,
  equipment,
  equipmentLabel,
  featureLabels,
  features,
  isEquipment,
  type Feature,
} from "@/modules/needs/labels";
import { currencySchema } from "@/modules/needs/schema";
import {
  formValues,
  parseFormValues,
  type FormValues,
  type HomeKindChoice,
  type Problem,
} from "./form-values";
import { homeKindLabels, isRoom } from "./home-kind";
import type { Facts } from "./schema";

const kindChoices: { value: HomeKindChoice; label: string }[] = [
  { value: "whole_home", label: homeKindLabels.whole_home },
  { value: "private_room", label: homeKindLabels.private_room },
  { value: "shared_room", label: homeKindLabels.shared_room },
  { value: "", label: "No sé" },
];

export const actionsClass = "flex flex-col gap-2 md:flex-row md:items-center";

const currencies = currencySchema.options.map((currency) => (
  <option key={currency} value={currency}>
    {currencyLabels[currency]}
  </option>
));

export function FactsForm({
  initial,
  districts,
  submitLabel,
  saving = false,
  header,
  message,
  check,
  onSubmit,
  onCancel,
}: {
  initial?: Facts;
  districts: string[];
  submitLabel: string;
  saving?: boolean;
  header?: ReactNode;
  message?: ReactNode;
  check: (facts: Facts) => Problem | undefined;
  onSubmit: (facts: Facts) => void;
  onCancel: () => void;
}) {
  const [values, setValues] = useState(() => formValues(initial));
  const [problem, setProblem] = useState<Problem>();
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    form.current?.querySelector<HTMLElement>("[aria-invalid]")?.focus();
  }, [problem]);
  const errorOf = (field: keyof Facts) =>
    problem?.field === field ? problem.problem : undefined;
  const marked = (field: keyof Facts) =>
    invalid(`${field}-error`, errorOf(field));
  const current = initial?.district;
  const names =
    current && !districts.includes(current)
      ? [current, ...districts]
      : districts;

  const chosenKind =
    values.homeKind ||
    (initial?.homeKind === "shared_unclear" ? "shared_unclear" : null);
  const room = isRoom(chosenKind);

  function bind(name: keyof FormValues) {
    return {
      id: name,
      value: values[name],
      onChange: (event: { target: { value: string } }) => {
        setProblem(undefined);
        setValues({ ...values, [name]: event.target.value });
      },
    };
  }

  function number(
    name: keyof FormValues,
    mode: "decimal" | "numeric",
    placeholder?: string,
  ) {
    return (
      <Input
        {...bind(name)}
        {...marked(name as keyof Facts)}
        placeholder={placeholder}
        inputMode={mode}
        autoComplete="off"
        className="w-full min-w-0"
      />
    );
  }

  function yesNoField(feature: Feature) {
    return (
      <Field key={feature} id={feature} label={featureLabels[feature]}>
        <Select {...bind(feature)} className="w-full">
          <option value="" />
          <option value="yes">Sí</option>
          <option value="no">No</option>
        </Select>
      </Field>
    );
  }

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = parseFormValues(values, initial);
    if ("problem" in parsed) return setProblem(parsed);
    const refused = check(parsed.facts);
    if (refused) return setProblem(refused);
    onSubmit(parsed.facts);
  }

  return (
    <form ref={form} onSubmit={send} className="space-y-4">
      {header}
      <Field id="rent" label="Alquiler al mes" error={errorOf("rent")}>
        <Select
          {...bind("rentCurrency")}
          {...marked("rent")}
          aria-label="Moneda del alquiler"
        >
          <option value="">Moneda</option>
          {currencies}
        </Select>
        {number("rent", "decimal")}
      </Field>
      <Field id="district" label="Distrito" error={errorOf("district")}>
        <Select
          {...bind("district")}
          {...marked("district")}
          className="w-full"
        >
          <option value="">Elige</option>
          {names.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </Select>
      </Field>
      <Hint className="pt-2">Si no lo sabes, déjalo vacío.</Hint>
      <fieldset>
        <legend className="font-bold">Qué se alquila</legend>
        <div className="grid grid-cols-1 gap-x-4 md:grid-cols-2">
          {kindChoices.map(({ value, label }) => (
            <label
              key={value || "unknown"}
              className="flex min-h-12 cursor-pointer items-center gap-3"
            >
              <input
                type="radio"
                name="homeKind"
                value={value}
                checked={values.homeKind === value}
                onChange={() => {
                  setProblem(undefined);
                  setValues({ ...values, homeKind: value });
                }}
                className="size-5 shrink-0"
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
        {room && (
          <Hint className="pt-4">
            Área: la de la habitación, no la del depa.
          </Hint>
        )}
      </fieldset>
      <Field
        id="maintenance"
        label="Mantenimiento"
        error={errorOf("maintenance")}
      >
        <Select
          {...bind("maintenanceCurrency")}
          {...marked("maintenance")}
          aria-label="Moneda del mantenimiento"
          className={
            values.maintenanceCurrency === "included" ? "w-full" : undefined
          }
        >
          <option value="">Moneda</option>
          {currencies}
          <option value="included">Incluido</option>
        </Select>
        {values.maintenanceCurrency !== "included" &&
          number("maintenance", "decimal")}
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field id="areaM2" label="Área (m²)" error={errorOf("areaM2")}>
          {number("areaM2", "decimal")}
        </Field>
        {!room && (
          <Field id="bedrooms" label="Dormitorios" error={errorOf("bedrooms")}>
            {number("bedrooms", "numeric", "0 = mono")}
          </Field>
        )}
        {features.filter((name) => !isEquipment(name)).map(yesNoField)}
      </div>
      <fieldset className="border-t border-line pt-4">
        <legend className="float-left mb-3 font-display text-[1.0625rem] font-bold">
          {equipmentLabel}
        </legend>
        <div className="clear-both grid grid-cols-2 gap-4">
          {equipment.map(yesNoField)}
        </div>
      </fieldset>
      {problem
        ? !problem.field && <ErrorNotice>{problem.problem}</ErrorNotice>
        : message}
      <div className={actionsClass}>
        <Button type="submit" disabled={saving}>
          {saving ? "Guardando…" : submitLabel}
        </Button>
        <Button
          type="button"
          kind="secondary"
          disabled={saving}
          onClick={onCancel}
        >
          Cancelar
        </Button>
      </div>
    </form>
  );
}
