import { Card } from "@/components/card";
import type { Seller } from "./schema";

export function SellerDetails({ seller }: { seller: Seller }) {
  return (
    <p>
      {seller.name}
      <br />
      RUC {seller.ruc}
      <br />
      {seller.address}
      <br />
      {seller.email}
    </p>
  );
}

export function Draft({ missing }: { missing: string }) {
  return (
    <Card className="text-sm">
      <p>Borrador: {missing}</p>
    </Card>
  );
}
