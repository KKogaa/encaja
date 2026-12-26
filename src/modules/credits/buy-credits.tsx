import { ButtonLink, type ButtonKind } from "@/components/button";
import { formatPrice } from "@/modules/purchases/labels";

export const notOnSale = "Aún no se pueden comprar.";

export function BuyCredits({
  priceFrom,
  from,
  variant,
}: {
  priceFrom: number;
  from: "/opciones" | "/comparar" | "/alertas";
  variant: ButtonKind;
}) {
  return (
    <ButtonLink href={`/creditos?volver=${from}`} kind={variant}>
      Comprar créditos, desde {formatPrice(priceFrom)}
    </ButtonLink>
  );
}
