import { ButtonLink, type ButtonKind } from "@/components/button";
import { formatPrice } from "@/modules/purchases/labels";
import { creditsPath } from "@/modules/purchases/schema";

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
    <ButtonLink
      href={creditsPath(from)}
      kind={variant}
      icon={variant === "primary" ? "arrow-right" : undefined}
    >
      <span>
        Comprar créditos, desde{" "}
        <span className="whitespace-nowrap">{formatPrice(priceFrom)}</span>
      </span>
    </ButtonLink>
  );
}
