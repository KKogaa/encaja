import { Page } from "@/components/page";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getBalance } from "@/modules/credits/data";
import { purchaseStatusAction } from "@/modules/purchases/actions";
import { seller } from "@/modules/purchases/config";
import { findOwnPurchase } from "@/modules/purchases/data";
import { PurchaseDetails } from "@/modules/purchases/purchase-details";
import { canBeRefunded } from "@/modules/purchases/refunds";
import { optionalUser } from "@/server/auth";
import { SignedOut } from "@/server/auth/signed-out";

export const metadata: Metadata = { title: "Tu compra · encaja" };

async function OwnPurchase({ ownerId, id }: { ownerId: string; id: string }) {
  const purchase = await findOwnPurchase(ownerId, id);
  if (!purchase) notFound();
  const [balance, refundable] = await Promise.all([
    getBalance(ownerId),
    canBeRefunded(ownerId, purchase),
  ]);
  return (
    <PurchaseDetails
      purchase={purchase}
      balance={balance}
      refundable={refundable}
      seller={seller()}
      readStatus={purchaseStatusAction}
    />
  );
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
