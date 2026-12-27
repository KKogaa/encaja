import { compareLimits } from "@/modules/comparison/compare-rows";
import { ButtonLink } from "@/components/button";
import { Page, PageTitle } from "@/components/page";
import type { Metadata } from "next";
import { connection } from "next/server";
import { deleteAccountAction } from "@/modules/account/actions";
import { DeleteAccount } from "@/modules/account/delete-account";
import { PlaceRow } from "@/modules/account/place-row";
import {
  allowAssistantAction,
  disconnectAssistantAction,
  setDailyLimitAction,
} from "@/modules/assistant/actions";
import { listAssistants } from "@/modules/assistant/assistants";
import { assistantConfig } from "@/modules/assistant/config";
import { AlertsLink } from "@/modules/alerts/alerts-link";
import { MyAssistants } from "@/modules/assistant/my-assistants";
import { getDailyLimit } from "@/modules/assistant/spending";
import { notOnSale } from "@/modules/credits/buy-credits";
import { BalanceHistory } from "@/modules/credits/balance-history";
import { creditsConfig } from "@/modules/credits/config";
import { getBalance, getBalanceHistory } from "@/modules/credits/data";
import { creditCount, noCredits } from "@/modules/credits/labels";
import { resultPrice } from "@/modules/credits/schema";
import { getOwnListings, getOwnSaleListings } from "@/modules/listings/data";
import { packsOnSale } from "@/modules/purchases/config";
import { listOwnPurchases } from "@/modules/purchases/data";
import {
  OwnPurchases,
  RefundInProcess,
  UnfinishedPurchase,
} from "@/modules/purchases/own-purchases";
import { optionalUser } from "@/server/auth";
import { SignedOut } from "@/server/auth/signed-out";

export const metadata: Metadata = { title: "Tu cuenta · encaja" };

function savedText(count: number): string {
  if (count === 0) return "Ninguno guardado";
  return count === 1 ? "1 guardado" : `${count} guardados`;
}

async function Assistants({ ownerId }: { ownerId: string }) {
  const [assistants, dailyLimit] = await Promise.all([
    listAssistants(ownerId),
    getDailyLimit(ownerId),
  ]);
  return (
    <MyAssistants
      assistants={assistants}
      dailyLimit={dailyLimit}
      listsPerCredit={creditsConfig().assistantLists}
      disconnect={disconnectAssistantAction}
      allow={allowAssistantAction}
      saveDailyLimit={setDailyLimitAction}
    />
  );
}

async function loadAccount(ownerId: string) {
  const [balance, changes, purchases, rentals, sales] = await Promise.all([
    getBalance(ownerId),
    getBalanceHistory(ownerId),
    listOwnPurchases(ownerId),
    getOwnListings(ownerId),
    getOwnSaleListings(ownerId),
  ]);
  return {
    balance,
    changes,
    purchases,
    saved: rentals.length + sales.length,
  };
}

export default async function AccountPage() {
  await connection();
  const user = await optionalUser();
  const title = <PageTitle>Tu cuenta</PageTitle>;

  if (!user) {
    return (
      <Page title={title} overlap>
        <SignedOut invitation="Ingresa para ver tu cuenta." />
      </Page>
    );
  }

  const { balance, changes, purchases, saved } = await loadAccount(user.id);
  const onSale = packsOnSale() !== undefined;
  const assistantsOn = assistantConfig().enabled;

  return (
    <Page
      title={
        <>
          {title}
          <p className="font-(family-name:--font-gabarito) text-[1.75rem] leading-[1.1] font-bold md:text-4xl">
            {balance < resultPrice ? noCredits : creditCount(balance)}
          </p>
          {!onSale && balance < resultPrice && (
            <p className="text-sm">{notOnSale}</p>
          )}
          <RefundInProcess purchases={purchases} />
        </>
      }
      action={
        onSale && (
          <ButtonLink href="/creditos" icon="plus">
            Comprar créditos
          </ButtonLink>
        )
      }
      overlap
    >
      <div className="space-y-3">
        {purchases[0]?.status === "pending" && (
          <UnfinishedPurchase latest={purchases[0]} />
        )}
        <div className="grid gap-2.5 md:auto-cols-fr md:grid-flow-col">
          <AlertsLink ownerId={user.id} />
          <PlaceRow
            place="avisos"
            href="/avisos"
            name="Tus avisos"
            detail={savedText(saved)}
          />
          <PlaceRow
            place="comparar"
            href="/comparar"
            name="Comparar"
            detail={`De ${compareLimits.min} a ${compareLimits.max} avisos`}
          />
        </div>
        <div
          className={`grid items-start gap-3 ${assistantsOn ? "md:grid-cols-2" : ""}`}
        >
          <BalanceHistory changes={changes}>
            <OwnPurchases purchases={purchases} />
          </BalanceHistory>
          {assistantsOn && <Assistants ownerId={user.id} />}
        </div>
      </div>
      <DeleteAccount deleteAccount={deleteAccountAction} />
    </Page>
  );
}
