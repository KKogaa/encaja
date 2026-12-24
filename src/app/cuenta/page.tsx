import { Page, PageTitle } from "@/components/page";
import type { Metadata } from "next";
import { connection } from "next/server";
import { deleteAccountAction } from "@/modules/account/actions";
import { DeleteAccount } from "@/modules/account/delete-account";
import {
  connectAssistantAction,
  disconnectAssistantAction,
  setDailyLimitAction,
} from "@/modules/assistant/actions";
import { assistantConfig } from "@/modules/assistant/config";
import { AlertsLink } from "@/modules/alerts/alerts-link";
import { ConnectAssistant } from "@/modules/assistant/connect-assistant";
import { getConnection } from "@/modules/assistant/data";
import { getDailyLimit } from "@/modules/assistant/spending";
import { BuyCredits } from "@/modules/credits/buy-credits";
import { BalanceHistory } from "@/modules/credits/balance-history";
import { getBalance, getBalanceHistory } from "@/modules/credits/data";
import { balanceText } from "@/modules/credits/labels";
import { resultPrice } from "@/modules/credits/schema";
import { packOnSale } from "@/modules/purchases/config";
import { listOwnPurchases } from "@/modules/purchases/data";
import {
  OwnPurchases,
  RefundInProcess,
} from "@/modules/purchases/own-purchases";
import { optionalUser } from "@/server/auth";
import { isClerkConfigured } from "@/server/auth/config";

export const metadata: Metadata = { title: "Tu cuenta · encaja" };

async function Credits({ ownerId }: { ownerId: string }) {
  const [balance, changes, purchases] = await Promise.all([
    getBalance(ownerId),
    getBalanceHistory(ownerId),
    listOwnPurchases(ownerId),
  ]);
  const onSale = packOnSale() !== undefined;
  return (
    <div className="space-y-1">
      <p>
        {balanceText(balance)}{" "}
        {(onSale || balance < resultPrice) && <BuyCredits onSale={onSale} />}
      </p>
      <RefundInProcess purchases={purchases} />
      <BalanceHistory changes={changes} />
      {/* Only the open list is a card; the closed line stays on the page. */}
      <div className="[&_ul]:rounded-card [&_ul]:bg-card [&_ul]:px-4 [&_ul]:py-1 md:[&_ul]:px-5.5">
        <OwnPurchases purchases={purchases} />
      </div>
    </div>
  );
}

export default async function AccountPage() {
  await connection();
  const user = await optionalUser();

  return (
    <Page>
      <PageTitle>Tu cuenta</PageTitle>
      {user ? (
        <>
          <Credits ownerId={user.id} />
          <AlertsLink ownerId={user.id} />
          {assistantConfig().enabled && (
            <ConnectAssistant
              connection={await getConnection(user.id)}
              dailyLimit={await getDailyLimit(user.id)}
              connect={connectAssistantAction}
              disconnect={disconnectAssistantAction}
              saveDailyLimit={setDailyLimitAction}
            />
          )}
          <DeleteAccount deleteAccount={deleteAccountAction} />
        </>
      ) : (
        <p>
          {isClerkConfigured()
            ? "Ingresa para ver tu cuenta."
            : "Las cuentas aún no están disponibles."}
        </p>
      )}
    </Page>
  );
}
