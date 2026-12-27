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
import { currencyLabels, featureLabels } from "@/modules/needs/labels";
import { currencySchema } from "@/modules/needs/schema";
import { actionsClass } from "./facts-form";
import type { SaleFacts } from "./sale-facts";
import {
  parseSaleFormValues,
  saleFeatures,
  saleFormValues,
  type SaleFormValues,
  type SaleProblem,
} from "./sale-form-values";

const kindChoices: {
  value: SaleFormValues["propertyType"];
  label: string;
}[] = [
  { value: "apartment", label: "Depa" },
  { value: "house", label: "Casa" },
  { value: "", label: "No sé" },
];

const currencies = currencySchema.options.map((currency) => (
  <option key={currency} value={currency}>
    {currencyLabels[currency]}
  </option>
));

export function SaleFactsForm({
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
  initial?: SaleFacts;
  districts: string[];
  submitLabel: string;
  saving?: boolean;
  header?: ReactNode;
  message?: ReactNode;
  check: (facts: SaleFacts) => SaleProblem | undefined;
  onSubmit: (facts: SaleFacts) => void;
  onCancel: () => void;
}) {
  const [values, setValues] = useState(() => saleFormValues(initial));
  const [problem, setProblem] = useState<SaleProblem>();
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    form.current?.querySelector<HTMLElement>("[aria-invalid]")?.focus();
  }, [problem]);
  const errorOf = (field: keyof SaleFacts) =>
    problem?.field === field ? problem.problem : undefined;
  const marked = (field: keyof SaleFacts) =>
    invalid(`sale-${field}-error`, errorOf(field));
  const current = initial?.district;
  const names =
    current && !districts.includes(current)
      ? [current, ...districts]
      : districts;

  function bind(name: keyof SaleFormValues) {
    return {
      id: `sale-${name}`,
      value: values[name],
      onChange: (event: { target: { value: string } }) => {
        setProblem(undefined);
        setValues({ ...values, [name]: event.target.value });
      },
    };
  }

  function number(
    name: "salePrice" | "maintenance" | "areaM2" | "builtAreaM2",
    placeholder?: string,
  ) {
    return (
      <Input
        {...bind(name)}
        {...marked(name)}
        placeholder={placeholder}
        inputMode="decimal"
        autoComplete="off"
        className="w-full min-w-0"
      />
    );
  }

  function count(name: "bedrooms" | "ageYears", placeholder: string) {
    return (
      <Input
        {...bind(name)}
        {...marked(name)}
        placeholder={placeholder}
        inputMode="numeric"
        autoComplete="off"
        className="w-full min-w-0"
      />
    );
  }

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = parseSaleFormValues(values, initial);
    if ("problem" in parsed) return setProblem(parsed);
    const refused = check(parsed.facts);
    if (refused) return setProblem(refused);
    onSubmit(parsed.facts);
  }

  return (
    <form ref={form} onSubmit={send} className="space-y-4">
      {header}
      <Field
        id="sale-salePrice"
        label="Precio total"
        error={errorOf("salePrice")}
      >
        <Select
          {...bind("priceCurrency")}
          {...marked("salePrice")}
          aria-label="Moneda del precio"
        >
          <option value="">Moneda</option>
          {currencies}
        </Select>
        {number("salePrice")}
      </Field>
      <Field id="sale-district" label="Distrito" error={errorOf("district")}>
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
        <legend className="font-bold">Qué se vende</legend>
        <div className="flex flex-wrap gap-x-6">
          {kindChoices.map(({ value, label }) => (
            <label
              key={value || "unknown"}
              className="flex min-h-12 cursor-pointer items-center gap-3"
            >
              <input
                type="radio"
                name="propertyType"
                value={value}
                checked={values.propertyType === value}
                onChange={() => {
                  setProblem(undefined);
                  setValues({ ...values, propertyType: value });
                }}
                className="size-5 shrink-0"
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid grid-cols-2 items-end gap-4">
        <Field
          id="sale-areaM2"
          label="Área total (m²)"
          error={errorOf("areaM2")}
        >
          {number("areaM2")}
        </Field>
        <Field
          id="sale-builtAreaM2"
          label="Área construida (m²)"
          error={errorOf("builtAreaM2")}
        >
          {number("builtAreaM2")}
        </Field>
        <Field
          id="sale-bedrooms"
          label="Dormitorios"
          error={errorOf("bedrooms")}
        >
          {count("bedrooms", "0 = mono")}
        </Field>
        <Field
          id="sale-ageYears"
          label="Antigüedad (años)"
          error={errorOf("ageYears")}
        >
          {count("ageYears", "0 = estreno")}
        </Field>
      </div>
      <Field
        id="sale-maintenance"
        label="Mantenimiento al mes"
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
        {values.maintenanceCurrency !== "included" && number("maintenance")}
      </Field>
      <details>
        <summary className="min-h-11 cursor-pointer py-3 font-semibold">
          Agregar más datos
        </summary>
        <div className="grid grid-cols-2 gap-4 pt-2">
          {saleFeatures.map((feature) => (
            <Field
              key={feature}
              id={`sale-${feature}`}
              label={featureLabels[feature]}
            >
              <Select {...bind(feature)} className="w-full">
                <option value="" />
                <option value="yes">Sí</option>
                <option value="no">No</option>
              </Select>
            </Field>
          ))}
          <Field id="sale-saleCondition" label="Estado">
            <Select {...bind("saleCondition")} className="w-full">
              <option value="" />
              <option value="new">De estreno</option>
              <option value="resale">De segunda</option>
            </Select>
          </Field>
        </div>
      </details>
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
