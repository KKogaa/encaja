// @vitest-environment node
import { renderToReadableStream } from "react-dom/server";
import { expect, it, vi } from "vitest";
import CreditsPage from "./page";

const mocks = vi.hoisted(() => ({ getBalance: vi.fn() }));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/server/auth", () => ({
  optionalUser: async () => ({ id: "user_1" }),
}));
vi.mock("@/modules/credits/data", () => ({ getBalance: mocks.getBalance }));
vi.mock("@/modules/purchases/data", () => ({
  listOwnPurchases: async () => [],
}));
vi.mock("@/modules/purchases/actions", () => ({ buyPackAction: vi.fn() }));
vi.mock("@/modules/purchases/config", () => ({
  packsOnSale: () => [{ credits: 10, priceInCentimos: 1250 }],
  seller: () => ({ name: "Vendedor Inventado S.A.C.", ruc: "20000000001" }),
}));

it.each([
  [0, false],
  [2, true],
])(
  "says what a credit pays and who sells, with %i credits",
  async (balance, saysBalance) => {
    mocks.getBalance.mockResolvedValue(balance);

    const stream = await renderToReadableStream(await CreditsPage());
    await stream.allReady;
    const html = await new Response(stream).text();

    expect(html.includes("Te quedan 2 créditos.")).toBe(saysBalance);
    expect(html).toContain(
      "Un crédito paga una lista de opciones con 3 ajustes",
    );
    expect(html).toContain("Vendedor Inventado S.A.C., RUC\u00a020000000001");
    expect(html).toContain("Al confirmarse el pago.");
  },
);
