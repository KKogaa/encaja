import { Page, PageTitle } from "@/components/page";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { alertsConfig } from "@/modules/alerts/config";
import { assistantConfig } from "@/modules/assistant/config";
import { creditsConfig } from "@/modules/credits/config";
import { creditPays } from "@/modules/credits/labels";
import { seller } from "@/modules/purchases/config";
import { Draft, SellerDetails } from "@/modules/purchases/seller-details";

export const metadata: Metadata = { title: "Términos · encaja" };

export default async function TermsPage() {
  await connection();
  const identity = seller();
  if (!identity) notFound();
  const pays = creditPays({
    refinements: creditsConfig().refinements.shortlist,
    alerts: alertsConfig().enabled,
    assistantLists: assistantConfig().enabled
      ? creditsConfig().assistantLists
      : undefined,
  });

  return (
    <Page overlap title={<PageTitle>Términos</PageTitle>}>
      <div className="max-w-160 space-y-6">
        <Draft missing="falta la revisión legal." />
        <section className="space-y-2">
          <h2>Quién vende</h2>
          <SellerDetails seller={identity} />
        </section>
        <section className="space-y-2">
          <h2>Qué compras</h2>
          <p>Créditos para usar en encaja. {pays}</p>
        </section>
        <section className="space-y-2">
          <h2>Cuándo los recibes</h2>
          <p>
            Cuando se confirma el pago. El pago se hace en Mercado Pago. Le
            enviamos tu correo para procesar el pago.
          </p>
        </section>
        <section className="space-y-2">
          <h2>Si eliminas tu cuenta</h2>
          <p>Pierdes los créditos que te queden.</p>
        </section>
        <section className="space-y-2">
          <h2>Devoluciones y vencimiento</h2>
          <p>[Por completar]</p>
        </section>
      </div>
    </Page>
  );
}
