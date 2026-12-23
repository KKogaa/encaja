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
    <p className="rounded border border-current/30 p-4 text-sm">
      Borrador: {missing}
    </p>
  );
}
