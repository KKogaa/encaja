import { TextLink } from "@/components/link";

export function BuyCredits({ onSale }: { onSale: boolean }) {
  return onSale ? (
    <TextLink href="/creditos">Comprar créditos</TextLink>
  ) : (
    "Aún no se pueden comprar."
  );
}
