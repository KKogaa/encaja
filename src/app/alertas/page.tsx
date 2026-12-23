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
import { packOnSale } from "@/modules/purchases/config";
import { optionalUser } from "@/server/auth";
import { isClerkConfigured } from "@/server/auth/config";

export const metadata: Metadata = { title: "Tus alertas · encaja" };

export default async function AlertsPage() {
  await connection();
  if (!alertsConfig().enabled) notFound();
  const user = await optionalUser();

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-6 py-8">
      <h1 className="text-3xl font-semibold">Tus alertas</h1>
      {user ? (
        <OwnAlertsView
          needs={await getOwnNeeds(user.id)}
          alerts={await getOwnAlerts(user.id)}
          onSale={packOnSale() !== undefined}
          save={setAlertLimitAction}
          turnOff={turnOffAlertsAction}
        />
      ) : (
        <p>
          {isClerkConfigured()
            ? "Ingresa para recibir alertas."
            : "Las cuentas aún no están disponibles."}
        </p>
      )}
    </main>
  );
}
