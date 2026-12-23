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
    <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-6 py-8">
      <h1 className="text-3xl font-semibold">Comprar créditos</h1>
      {!pack && <p>Aún no se pueden comprar créditos.</p>}
      {pack && !user && <p>Ingresa para comprar créditos.</p>}
      {pack && user && <Checkout ownerId={user.id} pack={pack} />}
    </main>
  );
}
