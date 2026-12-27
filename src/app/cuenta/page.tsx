import { Page, PageTitle } from "@/components/page";
import type { Metadata } from "next";
import { connection } from "next/server";
import { deleteAccountAction } from "@/modules/account/actions";
import { DeleteAccount } from "@/modules/account/delete-account";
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
import { TextLink } from "@/components/link";
import { notOnSale } from "@/modules/credits/buy-credits";
import { BalanceHistory } from "@/modules/credits/balance-history";
import { creditsConfig } from "@/modules/credits/config";
import { getBalance, getBalanceHistory } from "@/modules/credits/data";
import { balanceText } from "@/modules/credits/labels";
import { resultPrice } from "@/modules/credits/schema";
import { packsOnSale } from "@/modules/purchases/config";
import { listOwnPurchases } from "@/modules/purchases/data";
import {
  OwnPurchases,
  RefundInProcess,
  UnfinishedPurchase,
} from "@/modules/purchases/own-purchases";
import { optionalUser } from "@/server/auth";
import { SignedOut } from "@/server/auth/signed-out";
import { SignOutLink } from "@/server/auth/sign-out-link";

export const metadata: Metadata = { title: "Tu cuenta · encaja" };

async function Credits({ ownerId }: { ownerId: string }) {
  const [balance, changes, purchases] = await Promise.all([
    getBalance(ownerId),
    getBalanceHistory(ownerId),
    listOwnPurchases(ownerId),
  ]);
  const onSale = packsOnSale() !== undefined;
  return (
    <>
      {purchases[0]?.status === "pending" && (
        <UnfinishedPurchase latest={purchases[0]} />
      )}
      <div className="space-y-1">
        <p>
          {balanceText(balance)}{" "}
          {onSale ? (
            <TextLink href="/creditos">Comprar créditos</TextLink>
          ) : (
            balance < resultPrice && notOnSale
          )}
        </p>
        <RefundInProcess purchases={purchases} />
        <BalanceHistory changes={changes} />
        <OwnPurchases purchases={purchases} />
      </div>
    </>
  );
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

const title = <PageTitle>Tu cuenta</PageTitle>;

export default async function AccountPage() {
  await connection();
  const user = await optionalUser();

  return (
    <Page>
      {user && assistantConfig().enabled ? (
        <div className="flex items-center justify-between gap-4">
          {title}
          <SignOutLink className="md:hidden" />
        </div>
      ) : (
        title
      )}
      {user ? (
        <>
          <Credits ownerId={user.id} />
          <AlertsLink ownerId={user.id} />
          {assistantConfig().enabled && <Assistants ownerId={user.id} />}
          <DeleteAccount deleteAccount={deleteAccountAction} />
        </>
      ) : (
        <SignedOut invitation="Ingresa para ver tu cuenta." />
      )}
    </Page>
  );
}
