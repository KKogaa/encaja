import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { findOwnPurchase } from "@/modules/purchases/data";
import { PurchaseDetails } from "@/modules/purchases/purchase-details";
import { optionalUser } from "@/server/auth";

export const metadata: Metadata = { title: "Tu compra · encaja" };

async function OwnPurchase({ ownerId, id }: { ownerId: string; id: string }) {
  const purchase = await findOwnPurchase(ownerId, id);
  if (!purchase) notFound();
  return <PurchaseDetails purchase={purchase} />;
}

export default async function PurchasePage({
  params,
}: PageProps<"/compras/[id]">) {
  const { id } = await params;
  const user = await optionalUser();

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-6 py-8">
      {user ? (
        <OwnPurchase ownerId={user.id} id={id} />
      ) : (
        <p>Ingresa para ver tu compra.</p>
      )}
    </main>
  );
}
