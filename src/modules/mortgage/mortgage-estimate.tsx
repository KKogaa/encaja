"use client";

import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/button";
import {
  FieldError,
  Hint,
  Input,
  invalid,
  Label,
  Select,
} from "@/components/field";
import { formatMoney } from "@/modules/listings/fact-rows";
import { currencyLabels } from "@/modules/needs/labels";
import type { Currency } from "@/modules/needs/schema";
import { todayInLima } from "@/modules/shared-listings/schema";
import { estimateMortgage, type Estimate } from "./estimate";
import { mortgageRate, type MortgageRate } from "./rate";

const terms = [10, 15, 20, 25];
const defaultTerm = 20;
const usualDownShare = 0.2;

function formatDate(date: string): string {
  return new Date(date).toLocaleDateString("es-PE", {
    dateStyle: "medium",
    timeZone: "UTC",
  });
}

function money(amount: number, currency: Currency): string {
  return formatMoney({ amount: Math.round(amount), currency });
}

function downPaymentError(
  typed: string,
  price: number,
  currency: Currency,
): string | undefined {
  if (!/^\d[\d,\s]*$/.test(typed))
    return "Escribe tu cuota inicial en números, sin decimales.";
  if (Number(typed.replace(/\D/g, "")) >= price)
    return `Debe ser menor que el precio: ${money(price, currency)}.`;
  return undefined;
}

function Unavailable({
  rate,
}: {
  rate: Exclude<MortgageRate, { status: "current" }>;
}) {
  return (
    <p>
      <strong>Ahora no podemos estimarla.</strong>{" "}
      {rate.status === "missing"
        ? "Todavía no tenemos una tasa de interés publicada para calcularla."
        : `La última tasa que tenemos es del ${formatDate(rate.date)}. Es muy antigua para dar un monto útil.`}
    </p>
  );
}

function Result({
  estimate: { loan, monthly },
  currency,
  rate,
}: {
  estimate: Estimate;
  currency: Currency;
  rate: Extract<MortgageRate, { status: "current" }>;
}) {
  const rows = [
    ["Préstamo", money(loan, currency)],
    ["Tasa usada", `${rate.annualRate.toFixed(2)} % anual`],
    ["Fecha de la tasa", formatDate(rate.date)],
  ];
  return (
    <>
      <p className="mb-1">
        <span className="font-display text-[1.375rem] leading-[1.15] font-bold whitespace-nowrap">
          {money(monthly, currency)}
        </span>{" "}
        al mes, monto referencial
      </p>
      <dl>
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-3">
            <dt className="text-muted">{label}</dt>
            <dd className="font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      <Hint className="mt-1.5">
        No incluye seguro de desgravamen, seguro del inmueble, tasación,
        comisiones del banco, gastos notariales y registrales ni alcabala. Cada
        banco usa su propia tasa.
      </Hint>
    </>
  );
}

function Calculator({
  price,
  currency,
  rate,
}: {
  price: number;
  currency: Currency;
  rate: Extract<MortgageRate, { status: "current" }>;
}) {
  const id = useId();
  const [error, setError] = useState<string>();
  const [estimate, setEstimate] = useState<Estimate>();

  function clear() {
    setError(undefined);
    setEstimate(undefined);
  }

  function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const typed = String(form.get("downPayment")).trim();
    const wrong = downPaymentError(typed, price, currency);
    setError(wrong);
    setEstimate(
      wrong
        ? undefined
        : estimateMortgage({
            price,
            downPayment: Number(typed.replace(/\D/g, "")),
            years: Number(form.get("years")),
            annualRate: rate.annualRate,
          }),
    );
  }

  return (
    <form className="mt-1.5 space-y-3" onChange={clear} onSubmit={calculate}>
      <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] items-start gap-3">
        <div className="space-y-1">
          <Label htmlFor={`${id}-down`}>Cuota inicial</Label>
          <div className="flex items-center gap-2">
            <span>{currencyLabels[currency]}</span>
            <Input
              id={`${id}-down`}
              name="downPayment"
              inputMode="numeric"
              autoComplete="off"
              placeholder={Math.round(price * usualDownShare).toLocaleString(
                "en-US",
              )}
              className="w-full min-w-0"
              {...invalid(`${id}-error`, error)}
            />
          </div>
          <FieldError id={`${id}-error`} error={error} />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`${id}-years`}>Plazo</Label>
          <Select
            id={`${id}-years`}
            name="years"
            defaultValue={defaultTerm}
            className="w-full"
          >
            {terms.map((years) => (
              <option key={years} value={years}>
                {years} años
              </option>
            ))}
          </Select>
        </div>
      </div>
      <Button type="submit" kind="secondary">
        Calcular cuota
      </Button>
      <div role="status">
        {estimate && (
          <Result estimate={estimate} currency={currency} rate={rate} />
        )}
      </div>
    </form>
  );
}

export function MortgageEstimate({
  price,
  currency,
}: {
  price: number;
  currency: Currency;
}) {
  const rate = mortgageRate(currency, todayInLima());
  return (
    <section className="border-t border-line pt-3 @min-[46rem]:max-w-120">
      <h3>Cuota mensual referencial</h3>
      {rate.status === "current" ? (
        <Calculator price={price} currency={currency} rate={rate} />
      ) : (
        <Unavailable rate={rate} />
      )}
    </section>
  );
}
