import { Card } from "@/components/card";
import { ListingFacts } from "@/modules/listings/listing-facts";
import type { Seller } from "./schema";

export function BeforePaying({ seller }: { seller: Seller }) {
  const rows = [
    ["Quién vende", `${seller.name}, RUC\u00a0${seller.ruc}`],
    ["Cuándo los recibes", "Al confirmarse el pago."],
  ] as const;
  return (
    <section className="space-y-3">
      <h2>Antes de pagar</h2>
      <Card>
        <ListingFacts
          stacked
          rows={rows.map(([label, value]) => ({
            label,
            value,
            missing: false,
          }))}
        />
      </Card>
    </section>
  );
}
