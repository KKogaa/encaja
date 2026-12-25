import { Page } from "@/components/page";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { findOwnPurchase } from "@/modules/purchases/data";
import { PurchaseDetails } from "@/modules/purchases/purchase-details";
import { optionalUser } from "@/server/auth";
import { SignedOut } from "@/server/auth/signed-out";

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
    <Page>
      {user ? (
        <OwnPurchase ownerId={user.id} id={id} />
      ) : (
        <SignedOut invitation="Ingresa para ver tu compra." />
      )}
    </Page>
  );
}
