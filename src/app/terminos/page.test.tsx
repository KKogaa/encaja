// @vitest-environment node
import { renderToReadableStream } from "react-dom/server";
import { expect, it, vi } from "vitest";
import TermsPage from "./page";

vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/modules/credits/config", () => ({
  creditsConfig: () => ({
    starting: 3,
    refinements: { shortlist: 3, comparison: 0, alert: 0 },
    reservationMs: 60_000,
  }),
}));
vi.mock("@/modules/alerts/config", () => ({
  alertsConfig: () => ({ enabled: true }),
}));
vi.mock("@/modules/assistant/config", () => ({
  assistantConfig: () => ({ enabled: true }),
}));
vi.mock("@/modules/purchases/config", () => ({
  seller: () => ({
    name: "Vendedor Inventado S.A.C.",
    ruc: "20000000001",
    address: "Calle Falsa 123",
    email: "ventas@example.com",
  }),
}));

it("uses the same credit sentence as /creditos", async () => {
  const page = await TermsPage();
  const stream = await renderToReadableStream(page);
  await stream.allReady;
  const html = await new Response(stream).text();

  expect(html).toContain(
    "Un crédito paga una lista de opciones con 3 ajustes, una comparación o un envío de alertas. Si nada encaja, no pagas. Lo que abra tu asistente de IA cuesta lo mismo.",
  );
});
