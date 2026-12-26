import { beforeEach, describe, expect, it, vi } from "vitest";
import { runAlertsCommand } from "./alerts-command";

const check = vi.hoisted(() => vi.fn());
vi.mock("./check-alerts", () => ({ checkAlerts: check }));

beforeEach(() => vi.stubEnv("MATCH_ALERTS", "on"));

describe("pnpm alerts", () => {
  it("fails and says that nothing was charged during an outage", async () => {
    check.mockResolvedValue({ status: "homes_unavailable" });

    expect(await runAlertsCommand()).toEqual({
      ok: false,
      lines: [
        "No se pudieron leer todos los avisos compartidos. No se envió ni se cobró ninguna alerta. La próxima revisión lo intentará otra vez.",
      ],
    });
  });

  it("counts the accounts of a finished run", async () => {
    check.mockResolvedValue({
      status: "checked",
      outcomes: ["sent", "sent", "no_match"],
    });

    const { ok, lines } = await runAlertsCommand();

    expect(ok).toBe(true);
    expect(lines[0]).toBe("Cuentas revisadas: 3");
    expect(lines[1]).toMatch(/: 2$/);
  });
});
