import { Page, PageTitle } from "@/components/page";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getBalance } from "@/modules/credits/data";
import { purchaseStatusAction } from "@/modules/purchases/actions";
import { seller } from "@/modules/purchases/config";
import { findOwnPurchase } from "@/modules/purchases/data";
import {
  PurchaseDetails,
  PurchaseIntro,
} from "@/modules/purchases/purchase-details";
import { PurchaseTitle } from "@/modules/purchases/purchase-updates";
import { canBeRefunded } from "@/modules/purchases/refunds";
import { optionalUser } from "@/server/auth";
import { SignedOut } from "@/server/auth/signed-out";

export const metadata: Metadata = { title: "Tu compra · encaja" };

export default async function PurchasePage({
  params,
}: PageProps<"/compras/[id]">) {
  const { id } = await params;
  const user = await optionalUser();
  if (!user)
    return (
      <Page overlap title={<PageTitle>Tu compra</PageTitle>}>
        <SignedOut invitation="Ingresa para ver tu compra." />
      </Page>
    );

  const purchase = await findOwnPurchase(user.id, id);
  if (!purchase) notFound();
  const [balance, refundable] = await Promise.all([
    getBalance(user.id),
    canBeRefunded(user.id, purchase),
  ]);
  return (
    <Page
      overlap
      title={<PurchaseTitle status={purchase.status} />}
      intro={<PurchaseIntro purchase={purchase} balance={balance} />}
    >
      <PurchaseDetails
        purchase={purchase}
        balance={balance}
        refundable={refundable}
        seller={seller()}
        readStatus={purchaseStatusAction}
      />
    </Page>
  );
}
