import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { finishFakePaymentAction } from "@/modules/purchases/fake-payment";
import { fakePaymentSecret } from "@/server/payments";

export const metadata: Metadata = { title: "Pago de prueba · encaja" };

const button =
  "w-full rounded border border-current/30 px-4 py-3 font-semibold";

export default async function FakePaymentPage({
  searchParams,
}: PageProps<"/pago-de-prueba">) {
  const { compra } = await searchParams;
  if (!fakePaymentSecret() || typeof compra !== "string") notFound();

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-6 py-8">
      <h1 className="text-3xl font-semibold">Pago de prueba</h1>
      <p>Solo para desarrollo. No se cobra nada.</p>
      <form action={finishFakePaymentAction} className="space-y-3">
        <input type="hidden" name="purchaseId" value={compra} />
        <button name="status" value="paid" className={button}>
          Aprobar
        </button>
        <button name="status" value="failed" className={button}>
          Rechazar
        </button>
        <button name="status" value="refunded" className={button}>
          Completar devolución
        </button>
        <button name="status" value="refund_failed" className={button}>
          Rechazar devolución
        </button>
      </form>
      <Link href={`/compras/${compra}`} className="block py-2 underline">
        Volver sin pagar
      </Link>
    </main>
  );
}
