// @vitest-environment node
import { renderToReadableStream } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import CreditsPage from "./page";

const mocks = vi.hoisted(() => ({
  getBalance: vi.fn(),
  optionalUser: vi.fn(),
  listOwnPurchases: vi.fn(),
  packsOnSale: vi.fn(),
  seller: vi.fn(),
  alertsEnabled: vi.fn(),
  assistantEnabled: vi.fn(),
  starting: vi.fn(),
  refinements: vi.fn(),
}));
vi.mock("@clerk/nextjs", () => ({
  SignInButton: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock("next/navigation", () => ({ usePathname: () => "/creditos" }));
vi.mock("@/server/auth", () => ({ optionalUser: mocks.optionalUser }));
vi.mock("@/modules/credits/data", () => ({ getBalance: mocks.getBalance }));
vi.mock("@/modules/credits/config", () => ({
  creditsConfig: () => ({
    starting: mocks.starting(),
    refinements: { shortlist: mocks.refinements(), comparison: 0, alert: 0 },
    assistantLists: 10,
    reservationMs: 60_000,
  }),
}));
vi.mock("@/modules/alerts/config", () => ({
  alertsConfig: () => ({ enabled: mocks.alertsEnabled() }),
}));
vi.mock("@/modules/assistant/config", () => ({
  assistantConfig: () => ({ enabled: mocks.assistantEnabled() }),
}));
vi.mock("@/modules/purchases/data", () => ({
  listOwnPurchases: mocks.listOwnPurchases,
}));
vi.mock("@/modules/purchases/actions", () => ({ buyPackAction: vi.fn() }));
vi.mock("@/modules/purchases/config", () => ({
  packsOnSale: mocks.packsOnSale,
  paymentSite: () => "Mercado Pago",
  seller: mocks.seller,
}));

const sampleSeller = {
  name: "Vendedor Inventado S.A.C.",
  ruc: "20000000001",
  address: "Calle Falsa 123",
  email: "ventas@example.com",
};

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "set");
  vi.stubEnv("CLERK_SECRET_KEY", "set");
  mocks.optionalUser.mockResolvedValue({ id: "user_1" });
  mocks.getBalance.mockResolvedValue(0);
  mocks.listOwnPurchases.mockResolvedValue([]);
  mocks.packsOnSale.mockReturnValue([{ credits: 10, priceInCentimos: 1250 }]);
  mocks.seller.mockReturnValue(sampleSeller);
  mocks.alertsEnabled.mockReturnValue(true);
  mocks.assistantEnabled.mockReturnValue(true);
  mocks.starting.mockReturnValue(3);
  mocks.refinements.mockReturnValue(3);
});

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
      "Un crédito paga una lista de opciones con 3 ajustes, una comparación o un envío de alertas. Si nada encaja, no pagas. Con tu asistente de IA, 1 crédito paga 10 listas.",
    );
    expect(html).not.toContain("cuesta lo mismo");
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

it("shows public prices when signed out without reading account data", async () => {
  mocks.optionalUser.mockResolvedValue(null);
  mocks.packsOnSale.mockReturnValue([
    { credits: 5, priceInCentimos: 990 },
    { credits: 12, priceInCentimos: 1990 },
  ]);

  const html = await read();

  expect(html).toContain("Cuánto cuesta");
  expect(html).toContain(
    "Un crédito paga una lista de opciones con 3 ajustes, una comparación o un envío de alertas. Si nada encaja, no pagas. Con tu asistente de IA, 1 crédito paga 10 listas.",
  );
  expect(html).toContain("Sin cuenta, la lista y la comparación son gratis.");
  expect(html).toContain(
    "Una cuenta nueva con correo verificado recibe 3 créditos.",
  );
  expect(html).toContain("5 créditos");
  expect(html).toContain("S/ 9.90");
  expect(html).toContain("Ingresar para comprar");
  expect(html).toContain("Precio total, con IGV.");
  expect(html).toContain("Antes de pagar");
  expect(html).not.toContain('type="radio"');
  expect(html).not.toContain("Te quedan");
  expect(mocks.getBalance).not.toHaveBeenCalled();
  expect(mocks.listOwnPurchases).not.toHaveBeenCalled();
});

it("omits starting credits, alerts and assistant when turned off", async () => {
  mocks.optionalUser.mockResolvedValue(null);
  mocks.starting.mockReturnValue(0);
  mocks.alertsEnabled.mockReturnValue(false);
  mocks.assistantEnabled.mockReturnValue(false);
  mocks.refinements.mockReturnValue(0);

  const html = await read();

  expect(html).toContain(
    "Un crédito paga una lista de opciones o una comparación. Si nada encaja, no pagas.",
  );
  expect(html).not.toContain("alertas");
  expect(html).not.toContain("asistente");
  expect(html).not.toContain("ajustes");
  expect(html).not.toContain("Una cuenta nueva");
});

it.each([null, { id: "user_1" }])(
  "says nothing is on sale without prices while explaining credits (%j)",
  async (user) => {
    mocks.optionalUser.mockResolvedValue(user);
    mocks.packsOnSale.mockReturnValue(undefined);
    mocks.seller.mockReturnValue(undefined);

    const html = await read();

    expect(html).toContain(
      "Un crédito paga una lista de opciones con 3 ajustes",
    );
    expect(html).toContain("Aún no se pueden comprar créditos.");
    expect(html).not.toContain("S/ ");
    expect(html).not.toContain("Antes de pagar");
    expect(html).not.toContain("Ingresar para comprar");
  },
);
