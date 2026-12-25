import { Page, PageTitle } from "@/components/page";
import type { Metadata } from "next";
import { connection } from "next/server";
import { getBalance } from "@/modules/credits/data";
import { balanceText } from "@/modules/credits/labels";
import { buyPackAction } from "@/modules/purchases/actions";
import { BuyPack } from "@/modules/purchases/buy-pack";
import { packOnSale } from "@/modules/purchases/config";
import { listOwnPurchases } from "@/modules/purchases/data";
import { UnfinishedPurchase } from "@/modules/purchases/own-purchases";
import type { Pack } from "@/modules/purchases/schema";
import { optionalUser } from "@/server/auth";
import { SignedOut } from "@/server/auth/signed-out";

export const metadata: Metadata = { title: "Comprar créditos · encaja" };

async function Checkout({ ownerId, pack }: { ownerId: string; pack: Pack }) {
  const [balance, purchases] = await Promise.all([
    getBalance(ownerId),
    listOwnPurchases(ownerId),
  ]);
  return (
    <>
      <UnfinishedPurchase latest={purchases[0]} />
      <p>{balanceText(balance)}</p>
      <BuyPack pack={pack} buy={buyPackAction} />
    </>
  );
}

export default async function CreditsPage() {
  await connection();
  const user = await optionalUser();
  const pack = packOnSale();

  return (
    <Page>
      <PageTitle>Comprar créditos</PageTitle>
      {!pack && <p>Aún no se pueden comprar créditos.</p>}
      {pack && !user && (
        <SignedOut invitation="Ingresa para comprar créditos." />
      )}
      {pack && user && <Checkout ownerId={user.id} pack={pack} />}
    </Page>
  );
}
