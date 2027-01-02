// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { joinedHomes } from "../../../tests/joined-homes";
import { currentIds } from "./current-ids";

const readCodes = vi.hoisted(() => vi.fn());
vi.mock("@/modules/extracto-homes/codes", () => ({
  readCurrentCodes: readCodes,
}));

beforeEach(() => {
  readCodes.mockReset().mockImplementation(joinedHomes({ old: "new" }));
});

async function translated(ids: string[]) {
  const codes = await currentIds(ids);
  return codes.status === "read" ? ids.map(codes.currentId) : codes.status;
}

describe("currentIds", () => {
  it("changes only the code of extracto's homes", async () => {
    expect(
      await translated([
        "extracto/old",
        "extracto-sales/old",
        "extracto/other",
        "test-agency/old",
        "old",
      ]),
    ).toEqual([
      "extracto/new",
      "extracto-sales/new",
      "extracto/other",
      "test-agency/old",
      "old",
    ]);
    expect(readCodes).toHaveBeenCalledExactlyOnceWith(["old", "other"]);
  });

  it("is unavailable when the codes can't be read", async () => {
    readCodes.mockResolvedValue({ status: "unavailable" });

    expect(await translated(["extracto/old"])).toBe("unavailable");
  });
});
