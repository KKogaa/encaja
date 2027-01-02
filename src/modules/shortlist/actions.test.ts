// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  nothingStatedForSale,
  typedSaleListing,
} from "@/modules/listings/sale-listing";
import { selectSalesAction } from "./actions";
import { matchConfig } from "./match-config";

const rank = vi.fn();
vi.mock("./own-sales", () => ({
  rankSalesFor: (...args: unknown[]) => rank(...args),
}));
vi.mock("./own-shortlist", () => ({ openOwnShortlist: vi.fn() }));
vi.mock("./select-shared", () => ({ selectShared: vi.fn() }));
vi.mock("./explain-shortlist", () => ({ explainShortlist: vi.fn() }));
vi.mock("./read-request", () => ({ readRequest: vi.fn() }));

const needs = {
  operation: "buy",
  budget: { maxTotal: 150000, currency: "USD", priority: "must" },
  districts: { slugs: ["lince"], priority: "must" },
};
const sale = typedSaleListing({
  ...nothingStatedForSale,
  salePrice: { amount: 142000, currency: "USD" },
  district: "Lince",
});

beforeEach(() => rank.mockReset());

describe("selectSalesAction", () => {
  it("ranks the sales the browser sends", async () => {
    await selectSalesAction(needs, [sale]);

    expect(rank).toHaveBeenCalledExactlyOnceWith(
      needs,
      "free",
      [{ ...sale, id: "browser-0" }],
      20,
    );
  });

  it.each([
    ["not listings", [{ rent: 1 }]],
    ["too many", Array(matchConfig.maxBrowserSales + 1).fill(sale)],
  ])("refuses %s", async (_, pasted) => {
    await expect(selectSalesAction(needs, pasted)).rejects.toThrow(
      "The listings are not valid",
    );
    expect(rank).not.toHaveBeenCalled();
  });
});
