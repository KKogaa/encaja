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

function header() {
  const html = renderToStaticMarkup(
    <RootLayout params={Promise.resolve({})}>{null}</RootLayout>,
  );
  const page = new DOMParser().parseFromString(html, "text/html");
  return [...page.querySelectorAll("header nav a")].map((link) => [
    link.textContent,
    link.getAttribute("href"),
  ]);
}

describe("RootLayout", () => {
  it("puts the way to connect an assistant first in the top bar", () => {
    expect(header()).toEqual([
      ["Agregar a Claude o ChatGPT", "/conectar"],
      ["Mi cuenta", "/cuenta"],
    ]);
  });

  it("leaves the top bar as it was while access is off", () => {
    assistant.enabled = false;

    expect(header()).toEqual([["Mi cuenta", "/cuenta"]]);
  });
});
