// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { fakeDb } from "../../../tests/fake-db";
import { getOwnVisits, saveOwnVisit } from "./data";

const fake = fakeDb();
vi.mock("@/server/db", () => ({ getDb: () => fake.db }));

describe("visit answers", () => {
  it("are saved and read only by the listing's owner", async () => {
    const listingId = fake.insert("listing", { ownerId: "owner" }).id as string;
    const answer = { listingId, wouldVisit: true, reason: "near work" };

    expect(await saveOwnVisit("other", answer)).toBe("missing");
    expect(fake.rows("visit")).toEqual([]);
    expect(await saveOwnVisit("owner", answer)).toBe("saved");
    expect(await getOwnVisits("other")).toEqual({});
  });
});
