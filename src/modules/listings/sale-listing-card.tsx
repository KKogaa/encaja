import type { ReactNode } from "react";
import { Card } from "@/components/card";
import { saleHeading, unsaidDistrict } from "./home-title";
import { ListingFacts } from "./listing-facts";
import {
  saleFactRows,
  salePriceText,
  saleProvidedNote,
} from "./sale-fact-rows";
import type { SaleListing } from "./sale-listing";

export function SaleListingCard({
  listing,
  children,
}: {
  listing: SaleListing;
  children?: ReactNode;
}) {
  const { facts, source } = listing;
  const heading = saleHeading(facts);
  const district = unsaidDistrict(heading, facts.district);
  return (
    <Card>
      {children}
      <p className="w-fit rounded-sm bg-primary px-2 py-0.5 text-sm font-bold text-on-primary">
        En venta
      </p>
      <h2 className="mt-1.5">{heading.title}</h2>
      {district && (
        <p className="text-[0.9375rem] leading-snug font-medium">{district}</p>
      )}
      <p className="text-sm text-muted">Precio total</p>
      <p
        className={
          facts.salePrice
            ? "font-display text-[1.75rem] leading-[1.05] font-bold"
            : "text-muted italic"
        }
      >
        {salePriceText(facts)}
      </p>
      <ListingFacts
        rows={saleFactRows(facts)}
        url={source.url}
        note={saleProvidedNote(listing)}
      />
    </Card>
  );
}
