import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import RootLayout, { metadata } from "./layout";

const app = vi.hoisted(() => ({
  state: "signed-in",
  hasAccounts: true,
  hasAssistant: true,
  hasAlerts: true,
}));
vi.mock("next/font/google", () => ({
  Figtree: () => ({ variable: "" }),
  Gabarito: () => ({ variable: "" }),
}));
vi.mock("next/navigation", () => ({ usePathname: () => "/opciones" }));
vi.mock("@/server/auth/config", () => ({
  isClerkConfigured: () => app.hasAccounts,
}));
vi.mock("@clerk/nextjs", () => {
  type Children = { children: import("react").ReactNode };
  const Pass = ({ children }: Children) => children;
  return {
    ClerkProvider: Pass,
    SignInButton: Pass,
    SignOutButton: Pass,
    Show: ({ when, children }: Children & { when: string }) =>
      when === app.state ? children : null,
  };
});
vi.mock("@/modules/assistant/config", () => ({
  assistantConfig: () => ({ enabled: app.hasAssistant }),
}));
vi.mock("@/modules/alerts/config", () => ({
  alertsConfig: () => ({ enabled: app.hasAlerts }),
}));

beforeEach(() => {
  app.state = "signed-in";
  app.hasAccounts = true;
  app.hasAssistant = true;
  app.hasAlerts = true;
});

function bar() {
  const html = renderToStaticMarkup(
    <RootLayout params={Promise.resolve({})}>{null}</RootLayout>,
  );
  const page = new DOMParser().parseFromString(html, "text/html");
  return Array.from(
    page.querySelectorAll("header a, header button"),
    (control) => control.textContent || control.getAttribute("aria-label"),
  );
}

describe("RootLayout", () => {
  it("names the site, its language and its kind for link previews", () => {
    expect(metadata.openGraph).toEqual({
      siteName: "encaja",
      locale: "es_PE",
      type: "website",
    });
  });

  it("shows the places, the account and the way out once signed in", () => {
    expect(bar()).toEqual([
      "encaja",
      "Buscar",
      "Opciones",
      "Guardados",
      "Necesidades",
      "Alertas",
      "Mi cuenta",
      "Salir",
      "Abrir menú",
    ]);
  });

  it("shows the saved homes and the way in while signed out", () => {
    app.state = "signed-out";
    expect(bar()).toEqual(["encaja", "Guardados", "Ingresar"]);
  });

  it("shows no account button while accounts are off", () => {
    app.hasAccounts = false;
    app.hasAssistant = false;
    expect(bar()).toEqual(["encaja", "Guardados"]);
  });

  it("leaves out alerts and the assistant while they are off", () => {
    app.hasAssistant = false;
    app.hasAlerts = false;
    expect(bar()).toEqual([
      "encaja",
      "Buscar",
      "Opciones",
      "Guardados",
      "Necesidades",
      "Mi cuenta",
      "Salir",
      "Abrir menú",
    ]);
  });
});
