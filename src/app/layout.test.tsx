import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import RootLayout from "./layout";

const assistant = vi.hoisted(() => ({ enabled: true }));
vi.mock("next/font/google", () => ({
  Figtree: () => ({ variable: "" }),
  Gabarito: () => ({ variable: "" }),
}));
vi.mock("@/server/auth/config", () => ({ isClerkConfigured: () => true }));
vi.mock("@clerk/nextjs", () => {
  const Pass = ({ children }: { children: import("react").ReactNode }) =>
    children;
  return { ClerkProvider: Pass, Show: Pass, SignOutButton: Pass };
});
vi.mock("@/server/auth/sign-in-button", () => ({ SignIn: () => null }));
vi.mock("@/modules/assistant/config", () => ({
  assistantConfig: () => assistant,
}));

beforeEach(() => {
  assistant.enabled = true;
});

function render() {
  const html = renderToStaticMarkup(
    <RootLayout params={Promise.resolve({})}>{null}</RootLayout>,
  );
  return new DOMParser().parseFromString(html, "text/html");
}

function header() {
  const page = render();
  return [...page.querySelectorAll("header nav a")].map((link) => [
    link.textContent,
    link.getAttribute("href"),
  ]);
}

describe("RootLayout", () => {
  it("puts the way to connect an assistant first in the top bar", () => {
    expect(header()).toEqual([
      [
        "Conectar IA: Agregar a Claude o ChatGPTAgregar a Claude o ChatGPT",
        "/conectar",
      ],
      ["Mi cuenta", "/cuenta"],
    ]);
  });

  it("repeats the link below the bar for the narrowest phones", () => {
    const below = render().querySelector("header > div:last-child a");

    expect(below?.textContent).toBe("Agregar a Claude o ChatGPT");
    expect(below?.getAttribute("href")).toBe("/conectar");
  });

  it.each([
    [true, true],
    [false, false],
  ])("with access %s, phones leave Salir out of the bar: %s", (on, hidden) => {
    assistant.enabled = on;

    const signOut = render().querySelector("header nav button");

    expect(signOut?.textContent).toBe("Salir");
    expect(signOut?.classList.contains("max-md:hidden!")).toBe(hidden);
  });

  it("leaves the top bar as it was while access is off", () => {
    assistant.enabled = false;

    expect(header()).toEqual([["Mi cuenta", "/cuenta"]]);
  });
});
