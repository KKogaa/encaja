import Link from "next/link";

export function BuyCredits({ onSale }: { onSale: boolean }) {
  return onSale ? (
    <Link href="/creditos" className="underline">
      Comprar créditos
    </Link>
  ) : (
    "Aún no se pueden comprar."
  );
}
