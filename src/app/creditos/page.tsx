import { Page, PageTitle } from "@/components/page";
import type { Metadata } from "next";
import { getBalance } from "@/modules/credits/data";
import { creditsConfig } from "@/modules/credits/config";
import { balanceText, refinementCount } from "@/modules/credits/labels";
import { resultPrice } from "@/modules/credits/schema";
import { buyPackAction } from "@/modules/purchases/actions";
import { BuyPack } from "@/modules/purchases/buy-pack";
import { BeforePaying } from "@/modules/purchases/before-paying";
import { packsOnSale, paymentSite, seller } from "@/modules/purchases/config";
import { listOwnPurchases } from "@/modules/purchases/data";
import { UnfinishedPurchase } from "@/modules/purchases/own-purchases";
import {
  readReturnPath,
  type Packs,
  type ReturnPath,
  type Seller,
} from "@/modules/purchases/schema";
import { optionalUser } from "@/server/auth";
import { isClerkConfigured } from "@/server/auth/config";
import { VerifyEmail } from "@/server/auth/email-settings-button";
import { SignedOut } from "@/server/auth/signed-out";

export const metadata: Metadata = { title: "Comprar créditos · encaja" };

function lead(balance: number) {
  const { shortlist } = creditsConfig().refinements;
  const pays = `Un crédito paga una lista de opciones con ${refinementCount(shortlist)}, una comparación o un envío de alertas. Si nada encaja, no pagas.`;
  return balance < resultPrice ? pays : `${balanceText(balance)} ${pays}`;
}

async function Checkout({
  ownerId,
  packs,
  identity,
  returnPath,
}: {
  ownerId: string;
  packs: Packs;
  identity: Seller;
  returnPath?: ReturnPath;
}) {
  const [balance, purchases] = await Promise.all([
    getBalance(ownerId),
    listOwnPurchases(ownerId),
  ]);
  return (
    <>
      <UnfinishedPurchase latest={purchases[0]} />
      <p>{lead(balance)}</p>
      <div className="space-y-6 md:grid md:grid-cols-[30rem_1fr] md:items-start md:gap-8 md:space-y-0">
        <BuyPack
          packs={packs}
          returnPath={returnPath}
          site={paymentSite()}
          verifyEmail={isClerkConfigured() ? <VerifyEmail /> : undefined}
          buy={buyPackAction}
        />
        <BeforePaying seller={identity} returnPath={returnPath} />
      </div>
    </>
  );
}

export default async function CreditsPage({
  searchParams,
}: PageProps<"/creditos">) {
  const returnPath = readReturnPath((await searchParams).volver);
  const user = await optionalUser();
  const packs = packsOnSale();
  const identity = seller();

  return (
    <Page>
      <PageTitle>Comprar créditos</PageTitle>
      {!packs && <p>Aún no se pueden comprar créditos.</p>}
      {packs && !user && (
        <SignedOut invitation="Ingresa para comprar créditos." />
      )}
      {packs && identity && user && (
        <Checkout
          ownerId={user.id}
          packs={packs}
          identity={identity}
          returnPath={returnPath}
        />
      )}
    </Page>
  );
}
