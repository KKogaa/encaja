import { Button } from "@/components/button";
import { TextLink } from "@/components/link";
import { Page, PageTitle } from "@/components/page";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { finishFakePaymentAction } from "@/modules/purchases/fake-payment";
import { fakePaymentSecret } from "@/server/payments";

export const metadata: Metadata = { title: "Pago de prueba · encaja" };

export default async function FakePaymentPage({
  searchParams,
}: PageProps<"/pago-de-prueba">) {
  const { compra } = await searchParams;
  if (!fakePaymentSecret() || typeof compra !== "string") notFound();

  return (
    <Page title={<PageTitle>Pago de prueba</PageTitle>}>
      <p>Solo para desarrollo. No se cobra nada.</p>
      <form action={finishFakePaymentAction} className="space-y-3">
        <input type="hidden" name="purchaseId" value={compra} />
        <Button name="status" value="paid">
          Aprobar
        </Button>
        <Button name="status" value="failed" kind="secondary">
          Rechazar
        </Button>
        <Button name="status" value="refunded" kind="secondary">
          Completar devolución
        </Button>
        <Button name="status" value="refund_failed" kind="secondary">
          Rechazar devolución
        </Button>
        <Button name="status" value="partially_refunded" kind="secondary">
          Devolver una parte
        </Button>
        <Button name="status" value="charged_back" kind="secondary">
          Revertir pago
        </Button>
        <Button name="status" value="reimbursed" kind="secondary">
          Recuperar pago revertido
        </Button>
      </form>
      <TextLink href={`/compras/${compra}`} layout="centered">
        Volver sin pagar
      </TextLink>
    </Page>
  );
}
