import { afterAll, describe, expect, it } from "vitest";
import { getDb } from "@/server/db";
import { GET } from "./route";

describe("GET /api/districts", () => {
  afterAll(() => getDb().$disconnect());

  it("returns the districts stored in Postgres", async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      districts: [
        { slug: "jesus-maria", name: "Jesús María" },
        { slug: "lince", name: "Lince" },
        { slug: "miraflores", name: "Miraflores" },
        { slug: "san-isidro", name: "San Isidro" },
      ],
    });
  });
});
