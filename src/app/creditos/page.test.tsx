// @vitest-environment node
import { renderToReadableStream } from "react-dom/server";
import { expect, it, vi } from "vitest";
import CreditsPage from "./page";

const mocks = vi.hoisted(() => ({ getBalance: vi.fn() }));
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
  paymentSite: () => "Mercado Pago",
  seller: () => ({ name: "Vendedor Inventado S.A.C.", ruc: "20000000001" }),
}));

async function read(volver?: string) {
  const page = await CreditsPage({
    params: Promise.resolve({}),
    searchParams: Promise.resolve({ volver }),
  });
  const stream = await renderToReadableStream(page);
  await stream.allReady;
  return new Response(stream).text();
}

it.each([
  [0, false],
  [2, true],
])(
  "says what a credit pays and who sells, with %i credits",
  async (balance, saysBalance) => {
    mocks.getBalance.mockResolvedValue(balance);

    const html = await read();

    expect(html.includes("Te quedan 2 créditos.")).toBe(saysBalance);
    expect(html).toContain(
      "Un crédito paga una lista de opciones con 3 ajustes",
    );
    expect(html).toContain("Vendedor Inventado S.A.C., RUC\u00a020000000001");
    expect(html).toContain("Al confirmarse el pago.");
    expect(html).toContain("en Mercado Pago</button>");
  },
);

it.each([
  ["/comparar", true],
  ["https://example.com", false],
])("sends '%s' with the purchase: %s", async (volver, isKept) => {
  mocks.getBalance.mockResolvedValue(0);

  const html = await read(volver);

  expect(html.includes('name="volver"')).toBe(isKept);
  expect(html.includes("sigues donde estabas")).toBe(isKept);
});
