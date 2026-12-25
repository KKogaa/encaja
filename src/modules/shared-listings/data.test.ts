// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeDb } from "../../../tests/fake-db";
import { recordSource } from "./data";

const fake = fakeDb();
vi.mock("@/server/db", () => ({ getDb: () => fake.db }));

const source = {
  id: "invented-homes",
  name: "Invented Homes",
  evidence: "Invented agreement",
  grantedOn: "2026-12-01",
  allowPhotos: false,
  allowPaidUse: false,
  allowAssistant: false,
};

beforeEach(() => fake.reset());

describe("recordSource", () => {
  it("records a source once and keeps the first permission", async () => {
    expect(await recordSource(source)).toBe("recorded");
    expect(await recordSource({ ...source, allowPaidUse: true })).toBe(
      "exists",
    );

    expect(fake.rows("listingSource")).toMatchObject([
      { id: source.id, allowPaidUse: false },
    ]);
  });
});
