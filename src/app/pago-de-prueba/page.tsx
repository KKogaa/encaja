import { Button } from "@/components/button";
import { Card } from "@/components/card";
import { Icon } from "@/components/icon";
import { TextLink } from "@/components/link";
import { Page, PageTitle } from "@/components/page";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { finishFakePaymentAction } from "@/modules/purchases/fake-payment";
import { fakePaymentSecret } from "@/server/payments";

export const metadata: Metadata = { title: "Pago de prueba · encaja" };

const otherOutcomes = [
  ["failed", "Rechazar"],
  ["refunded", "Completar devolución"],
  ["refund_failed", "Rechazar devolución"],
  ["partially_refunded", "Devolver una parte"],
  ["charged_back", "Revertir pago"],
  ["reimbursed", "Recuperar pago revertido"],
] as const;

export default async function FakePaymentPage({
  searchParams,
}: PageProps<"/pago-de-prueba">) {
  const { compra } = await searchParams;
  if (!fakePaymentSecret() || typeof compra !== "string") notFound();

  return (
    <Page
      overlap
      title={<PageTitle>Pago de prueba</PageTitle>}
      intro="Solo para desarrollo. No se cobra nada."
    >
      <div className="max-w-130 space-y-3">
        <form action={finishFakePaymentAction} className="space-y-3">
          <input type="hidden" name="purchaseId" value={compra} />
          <Button name="status" value="paid" stretch>
            Aprobar
          </Button>
          <Card className="divide-y divide-line py-2 md:py-2">
            {otherOutcomes.map(([status, label]) => (
              <button
                key={status}
                name="status"
                value={status}
                className="flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 text-left font-bold hover:bg-tint active:bg-tint-strong"
              >
                {label}
                <span className="-rotate-90">
                  <Icon name="chevron-down" />
                </span>
              </button>
            ))}
          </Card>
        </form>
        <TextLink href={`/compras/${compra}`} layout="standalone">
          <span className="rotate-180">
            <Icon name="arrow-right" />
          </span>
          Volver sin pagar
        </TextLink>
      </div>
    </Page>
  );
}
