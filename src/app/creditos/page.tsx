import { Card } from "@/components/card";
import { Hint } from "@/components/field";
import { Page, PageTitle } from "@/components/page";
import type { Metadata } from "next";
import { alertsConfig } from "@/modules/alerts/config";
import { assistantConfig } from "@/modules/assistant/config";
import { getBalance } from "@/modules/credits/data";
import { creditsConfig } from "@/modules/credits/config";
import { balanceText, creditCount, creditPays } from "@/modules/credits/labels";
import { resultPrice } from "@/modules/credits/schema";
import { buyPackAction } from "@/modules/purchases/actions";
import { BuyPack, PackList } from "@/modules/purchases/buy-pack";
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
import { SignIn } from "@/server/auth/sign-in-button";

export const metadata: Metadata = { title: "Comprar créditos · encaja" };

const signedInTitle = "Comprar créditos";
const columns = "grid gap-3 md:grid-cols-2 md:items-start";

function whatACreditPays() {
  return creditPays({
    refinements: creditsConfig().refinements.shortlist,
    alerts: alertsConfig().enabled,
    assistantLists: assistantConfig().enabled
      ? creditsConfig().assistantLists
      : undefined,
  });
}

function signedOutFreeText() {
  const { starting } = creditsConfig();
  const base = "Sin cuenta, la lista y la comparación son gratis.";
  return starting > 0
    ? `${base} Una cuenta nueva con correo verificado recibe ${creditCount(starting)}.`
    : base;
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
  const pays = whatACreditPays();
  return (
    <Page
      overlap
      title={<PageTitle>{signedInTitle}</PageTitle>}
      intro={balance < resultPrice ? pays : `${balanceText(balance)} ${pays}`}
    >
      <div className="space-y-3">
        <UnfinishedPurchase latest={purchases[0]} />
        <div className={columns}>
          <BuyPack
            packs={packs}
            returnPath={returnPath}
            site={paymentSite()}
            verifyEmail={isClerkConfigured() ? <VerifyEmail /> : undefined}
            buy={buyPackAction}
          />
          <BeforePaying seller={identity} returnPath={returnPath} />
        </div>
      </div>
    </Page>
  );
}

export default async function CreditsPage({
  searchParams,
}: PageProps<"/creditos">) {
  const returnPath = readReturnPath((await searchParams).volver);
  const user = await optionalUser();
  const packs = packsOnSale();
  const identity = seller();
  const onSale = Boolean(packs && identity);

  if (!user) {
    return (
      <Page
        overlap
        title={<PageTitle>Cuánto cuesta</PageTitle>}
        intro={`${whatACreditPays()} ${signedOutFreeText()}`}
      >
        {onSale && packs && identity ? (
          <div className={columns}>
            <div className="space-y-3">
              <PackList packs={packs} />
              {isClerkConfigured() ? (
                <SignIn label="Ingresar para comprar" stretch />
              ) : (
                <p>Las cuentas aún no están disponibles.</p>
              )}
              <Hint>Precio total, con IGV.</Hint>
            </div>
            <BeforePaying seller={identity} returnPath={returnPath} />
          </div>
        ) : (
          <Card>
            <p>Aún no se pueden comprar créditos.</p>
          </Card>
        )}
      </Page>
    );
  }

  if (onSale && packs && identity) {
    return (
      <Checkout
        ownerId={user.id}
        packs={packs}
        identity={identity}
        returnPath={returnPath}
      />
    );
  }

  return (
    <Page
      overlap
      title={<PageTitle>{signedInTitle}</PageTitle>}
      intro={whatACreditPays()}
    >
      <Card>
        <p>Aún no se pueden comprar créditos.</p>
      </Card>
    </Page>
  );
}
