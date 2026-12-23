import { formatMoney } from "@/modules/listings/fact-rows";
import { needLabels } from "./labels";
import type { ShortlistResult } from "./schema";

export function rateText(rate: ShortlistResult["rate"]): string | undefined {
  if (rate === "not_needed") return undefined;
  if (rate === "unavailable")
    return "No hay tipo de cambio. No convertimos los precios en otra moneda.";
  const price = formatMoney({ amount: rate.solesPerDollar, currency: "PEN" });
  const date = new Date(rate.date).toLocaleDateString("es-PE", {
    dateStyle: "medium",
    timeZone: "UTC",
  });
  return `US$ 1 = ${price} (BCRP, ${date})`;
}

export function mostExcluding({
  need,
  excluded,
  total,
}: Extract<ShortlistResult["result"], { status: "nothing_fits" }>): string {
  return `Lo que más descartó: ${needLabels[need]} (${excluded} de ${total}).`;
}
