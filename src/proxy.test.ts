import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { describe, expect, it } from "vitest";
import { config } from "./proxy";

describe("proxy matcher", () => {
  it.each(["/", "/cuenta", "/api/searches/1", "/favicon.ico", "/missing.png"])(
    "covers %s, which can render the signed-in header",
    (url) => {
      expect(unstable_doesMiddlewareMatch({ config, url })).toBe(true);
    },
  );
});
