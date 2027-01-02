import { render, screen } from "@testing-library/react";
import { cloneElement, type ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AlertsPage from "./alertas/page";
import PurchasePage from "./compras/[id]/page";
import CreditsPage from "./creditos/page";
import AccountPage from "./cuenta/page";
import SavedHomesPage from "./guardados/page";

const mocks = vi.hoisted(() => ({ openSignIn: vi.fn(), readData: vi.fn() }));
vi.mock("@clerk/nextjs", () => ({
  SignInButton: ({
    children,
    ...options
  }: {
    children: ReactElement<{ onClick: () => void }>;
  }) => cloneElement(children, { onClick: () => mocks.openSignIn(options) }),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/here",
  useRouter: () => ({ push: vi.fn() }),
  notFound: () => {
    throw new Error("not found");
  },
}));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/server/auth", () => ({ optionalUser: async () => null }));
vi.mock("@/server/db", () => ({ getDb: mocks.readData }));
vi.mock("@/modules/alerts/config", () => ({
  alertsConfig: () => ({ enabled: true }),
}));
vi.mock("@/modules/assistant/config", () => ({
  assistantConfig: () => ({ enabled: false }),
}));
vi.mock("@/modules/purchases/config", () => ({
  packsOnSale: () => [{ credits: 10, priceInCentimos: 1250 }],
  paymentSite: () => "Mercado Pago",
  seller: () => ({
    name: "Vendedor Inventado S.A.C.",
    ruc: "20000000001",
    address: "Calle Falsa 123",
    email: "ventas@example.com",
  }),
}));

const pages = [
  ["/cuenta", "Ingresa para ver tu cuenta.", "Ingresar", () => AccountPage()],
  [
    "/guardados",
    "Ingresa para ver tus guardados.",
    "Ingresar",
    () => SavedHomesPage(),
  ],
  ["/alertas", "Ingresa para recibir alertas.", "Ingresar", () => AlertsPage()],
  [
    "/creditos",
    "Sin cuenta, la lista y la comparación son gratis.",
    "Ingresar para comprar",
    () =>
      CreditsPage({
        params: Promise.resolve({}),
        searchParams: Promise.resolve({}),
      }),
  ],
  [
    "/compras/[id]",
    "Ingresa para ver tu compra.",
    "Ingresar",
    () =>
      PurchasePage({
        params: Promise.resolve({ id: "purchase_1" }),
        searchParams: Promise.resolve({}),
      }),
  ],
] as const;

function setKeys(value: string) {
  vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", value);
  vi.stubEnv("CLERK_SECRET_KEY", value);
}

describe.each(pages)("%s signed out", (_path, invitation, button, page) => {
  beforeEach(() => {
    mocks.openSignIn.mockReset();
    mocks.readData.mockReset();
  });

  it("invites to sign in and comes back to the same page", async () => {
    setKeys("set");
    render(await page());

    screen.getByText(new RegExp(invitation));
    screen.getByRole("button", { name: button }).click();
    expect(mocks.openSignIn).toHaveBeenCalledExactlyOnceWith({
      mode: "modal",
      forceRedirectUrl: "/here",
      signUpForceRedirectUrl: "/here",
    });
    expect(mocks.readData).not.toHaveBeenCalled();
  });

  it("says accounts aren't available without Clerk", async () => {
    setKeys("");
    render(await page());

    screen.getByText("Las cuentas aún no están disponibles.");
    expect(screen.queryByRole("button", { name: button })).toBeNull();
    expect(mocks.readData).not.toHaveBeenCalled();
  });
});
