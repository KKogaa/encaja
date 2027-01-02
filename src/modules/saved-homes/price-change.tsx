import { formatMoney } from "@/modules/listings/fact-rows";
import type { Money } from "@/modules/listings/schema";
import { summaryOf, type SavedHomeKind, type SavedHomeView } from "./schema";

const priceNames: Record<SavedHomeKind, string> = {
  home: "El alquiler",
  room: "El alquiler",
  sale: "El precio",
  project: "El precio «desde»",
};

function rounded({ amount, currency }: Money): Money {
  return { amount: Math.round(amount), currency };
}

function unbroken(money: Money): string {
  return formatMoney(money).replaceAll(" ", "\u00a0");
}

export function PriceChange({
  view,
}: {
  view: Extract<SavedHomeView, { status: "live" }>;
}) {
  const current = summaryOf(view).price;
  if (!view.priceWhenSaved || !current) return null;
  const before = rounded(view.priceWhenSaved);
  const now = rounded(current);
  const difference = now.amount - before.amount;
  return (
    <p className="text-sm font-semibold">
      {priceNames[view.kind]} {difference < 0 ? "bajó" : "subió"}{" "}
      {unbroken({ ...now, amount: Math.abs(difference) })} desde que lo
      guardaste: de {unbroken(before)} a {unbroken(now)}
    </p>
  );
}
