// @vitest-environment node
import { renderToReadableStream } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import TermsPage from "./page";

const assistantEnabled = vi.hoisted(() => vi.fn(() => true));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/modules/credits/config", () => ({
  creditsConfig: () => ({
    starting: 3,
    refinements: { shortlist: 3, comparison: 0, alert: 0 },
    assistantLists: 10,
    reservationMs: 60_000,
  }),
}));
vi.mock("@/modules/alerts/config", () => ({
  alertsConfig: () => ({ enabled: true }),
}));
vi.mock("@/modules/assistant/config", () => ({
  assistantConfig: () => ({ enabled: assistantEnabled() }),
}));
vi.mock("@/modules/purchases/config", () => ({
  seller: () => ({
    name: "Vendedor Inventado S.A.C.",
    ruc: "20000000001",
    address: "Calle Falsa 123",
    email: "ventas@example.com",
  }),
}));

beforeEach(() => {
  assistantEnabled.mockReturnValue(true);
});

async function read() {
  const stream = await renderToReadableStream(await TermsPage());
  await stream.allReady;
  return new Response(stream).text();
}

it("uses the same credit sentence as /creditos", async () => {
  const html = await read();

  expect(html).toContain(
    "Un crédito paga una lista de opciones con 3 ajustes, una comparación o un envío de alertas. Si nada encaja, no pagas. Con tu asistente de IA, 1 crédito paga 10 listas.",
  );
});

it("leaves the assistant out when its access is off", async () => {
  assistantEnabled.mockReturnValue(false);

  const html = await read();

  expect(html).toContain("Si nada encaja, no pagas.</p>");
  expect(html).not.toContain("asistente");
});
