import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { describe, expect, it } from "vitest";
import { config } from "./proxy";

describe("proxy matcher", () => {
  it.each([
    "/",
    "/cuenta",
    "/api/searches/1",
    "/api/mcp/x",
    "/.well-known/oauth-protected-resource/api/mcp/x",
    "/api/mcp-other",
    "/missing.png",
    "/opciones/favicon.ico",
  ])("covers %s, which can render the signed-in header", (url) => {
    expect(unstable_doesMiddlewareMatch({ config, url })).toBe(true);
  });

  it.each(["/fotos/home-1/0123456789abcdef/320", "/fotos/missing"])(
    "leaves out %s, because a session cookie would stop Vercel from caching it",
    (url) => {
      expect(unstable_doesMiddlewareMatch({ config, url })).toBe(false);
    },
  );

  it.each([
    "/icon.svg",
    "/favicon.ico",
    "/apple-icon.png",
    "/opengraph-image.jpg",
  ])(
    "leaves out %s, because a Clerk development instance redirects whoever opens it",
    (url) => {
      expect(unstable_doesMiddlewareMatch({ config, url })).toBe(false);
    },
  );

  it.each(["/api/mcp", "/.well-known/oauth-protected-resource/api/mcp"])(
    "leaves out %s, because it verifies OAuth tokens itself",
    (url) => {
      expect(unstable_doesMiddlewareMatch({ config, url })).toBe(false);
    },
  );
});
