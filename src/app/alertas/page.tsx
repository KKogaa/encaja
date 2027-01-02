import { Page, PageTitle } from "@/components/page";
import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import {
  setAlertLimitAction,
  turnOffAlertsAction,
} from "@/modules/alerts/actions";
import { alertsConfig } from "@/modules/alerts/config";
import { getOwnAlerts } from "@/modules/alerts/data";
import { OwnAlertsView } from "@/modules/alerts/own-alerts";
import { getOwnNeeds } from "@/modules/needs/data";
import { listDistricts } from "@/modules/districts/data";
import { getSavedHomeIds } from "@/modules/saved-homes/data";
import { WithSavedHomes } from "@/modules/saved-homes/with-saved-homes";
import { lowestPrice } from "@/modules/purchases/config";
import { optionalUser } from "@/server/auth";
import { SignedOut } from "@/server/auth/signed-out";

export const metadata: Metadata = { title: "Tus alertas · encaja" };

export default async function AlertsPage() {
  await connection();
  if (!alertsConfig().enabled) notFound();
  const user = await optionalUser();

  return (
    <Page title={<PageTitle>Tus alertas</PageTitle>}>
      {user ? (
        <WithSavedHomes
          accountIds={await getSavedHomeIds(user.id)}
          districts={await listDistricts()}
        >
          <OwnAlertsView
            needs={await getOwnNeeds(user.id)}
            alerts={await getOwnAlerts(user.id)}
            priceFrom={lowestPrice()}
            save={setAlertLimitAction}
            turnOff={turnOffAlertsAction}
          />
        </WithSavedHomes>
      ) : (
        <SignedOut invitation="Ingresa para recibir alertas." />
      )}
    </Page>
  );
}
