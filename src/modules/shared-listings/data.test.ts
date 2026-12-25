// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { inWriteTransaction } from "@/server/write-transaction";
import { fakeDb } from "../../../tests/fake-db";
import { nothingStated } from "@/modules/listings/correct-facts";
import { recordSource, saveSharedListings } from "./data";

const fake = fakeDb();
vi.mock("@/server/db", () => ({ getDb: () => fake.db }));
vi.mock("@/server/write-transaction", { spy: true });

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
  it("looks for the source and creates it behind the write lock", async () => {
    vi.mocked(inWriteTransaction).mockClear();

    await recordSource(source);

    expect(inWriteTransaction).toHaveBeenCalledOnce();
  });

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

describe("saveSharedListings", () => {
  const listing = (code: string, areaM2: number) => ({
    code,
    facts: { ...nothingStated, areaM2 },
    url: null,
  });
  const saved = () =>
    fake
      .rows("sharedListing")
      .map(({ sourceId, code, facts }) => [
        sourceId,
        code,
        (facts as { areaM2: number }).areaM2,
      ]);

  it("replaces the file's homes and keeps the others", async () => {
    await saveSharedListings("other-homes", [listing("A", 40)]);
    await saveSharedListings(source.id, [listing("A", 50), listing("B", 60)]);

    await saveSharedListings(source.id, [listing("B", 65), listing("C", 70)]);

    expect(saved()).toEqual([
      ["other-homes", "A", 40],
      [source.id, "A", 50],
      [source.id, "B", 65],
      [source.id, "C", 70],
    ]);
  });
});
