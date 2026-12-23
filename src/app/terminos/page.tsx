import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { creditsConfig } from "@/modules/credits/config";
import { refinementCount } from "@/modules/credits/labels";
import { seller } from "@/modules/purchases/config";
import { Draft, SellerDetails } from "@/modules/purchases/seller-details";

export const metadata: Metadata = { title: "Términos · encaja" };

const heading = "font-semibold";

export default async function TermsPage() {
  await connection();
  const identity = seller();
  if (!identity) notFound();
  const adjustments = refinementCount(creditsConfig().refinements.shortlist);

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-6 py-8">
      <h1 className="text-3xl font-semibold">Términos</h1>
      <Draft missing="falta la revisión legal." />
      <section>
        <h2 className={heading}>Quién vende</h2>
        <SellerDetails seller={identity} />
      </section>
      <section>
        <h2 className={heading}>Qué compras</h2>
        <p>
          Créditos para usar en encaja. Un crédito paga una búsqueda, con{" "}
          {adjustments}, o una comparación. Si nada encaja, no pagas.
        </p>
      </section>
      <section>
        <h2 className={heading}>Cuándo los recibes</h2>
        <p>Cuando se confirma el pago.</p>
      </section>
      <section>
        <h2 className={heading}>Si eliminas tu cuenta</h2>
        <p>Pierdes los créditos que te queden.</p>
      </section>
      <section>
        <h2 className={heading}>Devoluciones y vencimiento</h2>
        <p>[Por completar]</p>
      </section>
    </main>
  );
}
