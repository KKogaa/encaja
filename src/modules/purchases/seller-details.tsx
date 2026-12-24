import { Card } from "@/components/card";
import { WaitNotice } from "@/components/notice";
import type { Seller } from "./schema";

export function SellerDetails({ seller }: { seller: Seller }) {
  return (
    <Card>
      <p className="wrap-anywhere">
        {seller.name}
        <br />
        RUC {seller.ruc}
        <br />
        {seller.address}
        <br />
        {seller.email}
      </p>
    </Card>
  );
}

export function Draft({ missing }: { missing: string }) {
  return (
    <WaitNotice>
      <p>Borrador: {missing}</p>
    </WaitNotice>
  );
}
