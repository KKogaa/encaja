import "server-only";
import { checkAlerts } from "./check-alerts";
import { alertsConfig } from "./config";
import { outcomeLabels, outcomes } from "./labels";

type Report = { ok: boolean; lines: string[] };

export async function runAlertsCommand(): Promise<Report> {
  if (!alertsConfig().enabled)
    return {
      ok: false,
      lines: ["Las alertas están apagadas. Actívalas con MATCH_ALERTS=on."],
    };
  const run = await checkAlerts();
  if (run.status === "homes_unavailable")
    return {
      ok: false,
      lines: [
        "No se pudieron leer todos los avisos compartidos. No se envió ni se cobró ninguna alerta. La próxima revisión lo intentará otra vez.",
      ],
    };
  const checked = run.outcomes;
  const counts = outcomes
    .map((outcome) => ({
      outcome,
      count: checked.filter((result) => result === outcome).length,
    }))
    .filter(({ count }) => count > 0);
  return {
    ok: !checked.includes("failed"),
    lines: [
      `Cuentas revisadas: ${checked.length}`,
      ...counts.map(
        ({ outcome, count }) => `${outcomeLabels[outcome]}: ${count}`,
      ),
    ],
  };
}
