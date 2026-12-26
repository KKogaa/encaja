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
  featureLabels,
  features,
} from "@/modules/needs/labels";
import { currencySchema } from "@/modules/needs/schema";
import {
  formValues,
  parseFormValues,
  type FormValues,
  type Problem,
} from "./form-values";
import type { Facts } from "./schema";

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
  message,
  check,
  onSubmit,
  onCancel,
}: {
  initial?: Facts;
  districts: string[];
  submitLabel: string;
  saving?: boolean;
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
      <Field
        id="maintenance"
        label="Mantenimiento"
        error={errorOf("maintenance")}
      >
        <Select
          {...bind("maintenanceCurrency")}
          {...marked("maintenance")}
          aria-label="Moneda del mantenimiento"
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
        <Field id="bedrooms" label="Dormitorios" error={errorOf("bedrooms")}>
          {number("bedrooms", "numeric", "0 = mono")}
        </Field>
        {features.map((feature) => (
          <Field key={feature} id={feature} label={featureLabels[feature]}>
            <Select {...bind(feature)} className="w-full">
              <option value="" />
              <option value="yes">Sí</option>
              <option value="no">No</option>
            </Select>
          </Field>
        ))}
      </div>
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
