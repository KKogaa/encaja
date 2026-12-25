// @vitest-environment node
import { describe, expect, it } from "vitest";
import { databaseConfig } from "./database-url";

const production = "libsql://encaja-owner.turso.io";
const preview = "libsql://encaja-preview-owner.turso.io";

const urlOf = (env: Record<string, string>) =>
  databaseConfig(env, "/work/encaja").url;

describe("databaseConfig on Vercel", () => {
  it.each([
    ["production", production],
    ["preview", preview],
  ])("uses the %s database", (VERCEL_ENV, TURSO_DATABASE_URL) => {
    const env = { VERCEL: "1", VERCEL_ENV, TURSO_DATABASE_URL };

    expect(urlOf(env)).toBe(TURSO_DATABASE_URL);
  });

  it.each([
    ["no URL", { VERCEL: "1", VERCEL_ENV: "production" }, "TURSO_DATABASE_URL"],
    [
      "an empty URL",
      { VERCEL: "1", VERCEL_ENV: "preview", TURSO_DATABASE_URL: "" },
      "TURSO_DATABASE_URL",
    ],
    [
      "no URL and only VERCEL_ENV",
      { VERCEL_ENV: "production" },
      "TURSO_DATABASE_URL",
    ],
    [
      "no VERCEL_ENV",
      { VERCEL: "1", TURSO_DATABASE_URL: production },
      "VERCEL_ENV",
    ],
    [
      "an unknown VERCEL_ENV",
      {
        VERCEL: "1",
        VERCEL_ENV: "development",
        TURSO_DATABASE_URL: production,
      },
      "VERCEL_ENV",
    ],
    [
      "preview with the production database",
      { VERCEL: "1", VERCEL_ENV: "preview", TURSO_DATABASE_URL: production },
      "TURSO_DATABASE_URL",
    ],
    [
      "production with the preview database",
      { VERCEL: "1", VERCEL_ENV: "production", TURSO_DATABASE_URL: preview },
      "TURSO_DATABASE_URL",
    ],
    [
      "production with the preview database in capitals",
      {
        VERCEL: "1",
        VERCEL_ENV: "production",
        TURSO_DATABASE_URL: "libsql://Encaja-Preview-owner.turso.io",
      },
      "TURSO_DATABASE_URL",
    ],
    [
      "a file",
      {
        VERCEL: "1",
        VERCEL_ENV: "production",
        TURSO_DATABASE_URL: "file:/work/encaja/data/encaja.db",
      },
      "TURSO_DATABASE_URL",
    ],
  ])("stops with %s and names the variable", (_, env, variable) => {
    expect(() => urlOf(env)).toThrow(variable);
  });

  it("never shows the URL in the error", () => {
    const env = { VERCEL_ENV: "preview", TURSO_DATABASE_URL: production };

    expect(() => urlOf(env)).not.toThrow("owner.turso.io");
  });
});

describe("databaseConfig outside Vercel", () => {
  it("uses the checkout's own file", () => {
    expect(databaseConfig({}, "/work/en caja")).toEqual({
      url: "file:///work/en%20caja/data/encaja.db",
      authToken: undefined,
      timeout: 5_000,
    });
  });

  it("uses the URL and the token that are set", () => {
    const env = { TURSO_DATABASE_URL: preview, TURSO_AUTH_TOKEN: "invented" };

    expect(databaseConfig(env, "/work/encaja")).toMatchObject({
      url: preview,
      authToken: "invented",
    });
  });
});
