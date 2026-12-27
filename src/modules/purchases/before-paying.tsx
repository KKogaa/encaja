import { Card } from "@/components/card";
import { ListingFacts } from "@/modules/listings/listing-facts";
import type { ReturnPath, Seller } from "./schema";

const arrival = "Al confirmarse el pago.";

export function BeforePaying({
  seller,
  returnPath,
}: {
  seller: Seller;
  returnPath?: ReturnPath;
}) {
  const rows = [
    ["Quién vende", `${seller.name}, RUC\u00a0${seller.ruc}`],
    [
      "Cuándo los recibes",
      returnPath
        ? `${arrival} Vuelves a encaja y sigues donde estabas.`
        : arrival,
    ],
  ] as const;
  return (
    <Card as="section" className="space-y-3">
      <h2>Antes de pagar</h2>
      <ListingFacts
        stacked
        rows={rows.map(([label, value]) => ({
          label,
          value,
          missing: false,
        }))}
      />
    </Card>
  );
}
