import { formatMoney } from "@/modules/listings/fact-rows";
import type { ShortlistResult } from "./schema";

export function RateNote({ rate }: { rate: ShortlistResult["rate"] }) {
  if (rate === "not_needed") return null;
  if (rate === "unavailable")
    return (
      <p role="alert">
        No hay tipo de cambio. No convertimos los precios en otra moneda.
      </p>
    );
  const price = formatMoney({ amount: rate.solesPerDollar, currency: "PEN" });
  const date = new Date(rate.date).toLocaleDateString("es-PE", {
    dateStyle: "medium",
    timeZone: "UTC",
  });
  return (
    <p className="text-sm">
      US$ 1 = {price} (BCRP, {date})
    </p>
  );
}
