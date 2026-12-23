"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { currencyLabels } from "@/modules/needs/labels";
import { currencySchema } from "@/modules/needs/schema";
import { formValues, parseFormValues, type FormValues } from "./form-values";
import type { Facts } from "./schema";

const control = "rounded border border-current/30 bg-transparent p-3";
export const primary =
  "bg-foreground text-background w-full rounded px-4 py-3 font-semibold disabled:opacity-60";
export const secondary = "w-full py-2 underline disabled:opacity-60";

const currencies = currencySchema.options.map((currency) => (
  <option key={currency} value={currency}>
    {currencyLabels[currency]}
  </option>
));

function Field({
  id,
  label,
  children,
}: {
  id: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block font-medium">
        {label}
      </label>
      <div className="flex gap-2">{children}</div>
    </div>
  );
}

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
  /** A reason to refuse facts that are valid one by one. */
  check: (facts: Facts) => string | undefined;
  onSubmit: (facts: Facts) => void;
  onCancel: () => void;
}) {
  const [values, setValues] = useState(() => formValues(initial));
  const [problem, setProblem] = useState<string>();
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
      <input
        {...bind(name)}
        placeholder={placeholder}
        inputMode={mode}
        autoComplete="off"
        className={`${control} w-full min-w-0`}
      />
    );
  }

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = parseFormValues(values);
    if ("problem" in parsed) return setProblem(parsed.problem);
    const refused = check(parsed.facts);
    if (refused) return setProblem(refused);
    onSubmit(parsed.facts);
  }

  return (
    <form onSubmit={send} className="space-y-4">
      <Field id="rent" label="Alquiler al mes">
        <select
          {...bind("rentCurrency")}
          aria-label="Moneda del alquiler"
          className={control}
        >
          <option value="">Moneda</option>
          {currencies}
        </select>
        {number("rent", "decimal")}
      </Field>
      <Field id="district" label="Distrito">
        <select {...bind("district")} className={`${control} w-full`}>
          <option value="">Elige</option>
          {names.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </Field>
      <p className="pt-2 text-sm">Si no lo sabes, déjalo vacío.</p>
      <Field id="maintenance" label="Mantenimiento">
        <select
          {...bind("maintenanceCurrency")}
          aria-label="Moneda del mantenimiento"
          className={control}
        >
          <option value="">Moneda</option>
          {currencies}
          <option value="included">Incluido</option>
        </select>
        {values.maintenanceCurrency !== "included" &&
          number("maintenance", "decimal")}
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field id="areaM2" label="Área (m²)">
          {number("areaM2", "decimal")}
        </Field>
        <Field id="bedrooms" label="Dormitorios">
          {number("bedrooms", "numeric", "0 = mono")}
        </Field>
      </div>
      {problem ? <p role="alert">{problem}</p> : message}
      <div className="flex flex-col gap-2">
        <button type="submit" disabled={saving} className={primary}>
          {submitLabel}
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={onCancel}
          className={secondary}
        >
          Cancelar
        </button>
      </div>
    </form>
  );
}
