// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { accountMark } from "@/server/account-mark";
import { fakeDb } from "../../../tests/fake-db";
import { deliverResult, getBalance, getBalanceHistory } from "./data";

const fake = fakeDb();
const verified = vi.fn(async () => true);
vi.mock("@/server/db", () => ({ getDb: () => fake.db }));
vi.mock("@/server/auth", () => ({ hasVerifiedEmail: () => verified() }));

function spend(
  request: string,
  produce: () => Promise<string | null> = async () => request,
  kind: "shortlist" | "comparison" = "comparison",
) {
  return deliverResult("renter", { kind, request, pay: true }, produce);
}

beforeEach(() => {
  fake.reset();
  verified.mockResolvedValue(true);
});

describe("starting credits", () => {
  it("are granted once", async () => {
    expect(await getBalance("renter")).toBe(3);
    expect(await getBalance("renter")).toBe(3);
  });

  it("are granted once to simultaneous requests", async () => {
    const balances = await Promise.all([
      getBalance("renter"),
      getBalance("renter"),
    ]);

    expect(balances).toEqual([3, 3]);
    expect(fake.rows("creditEntry")).toHaveLength(1);
  });

  it("check the email while no transaction is open", async () => {
    const open: boolean[] = [];
    verified.mockImplementation(async () => {
      open.push(fake.hasOpenTransaction());
      return true;
    });

    await getBalance("renter");

    expect(open).toEqual([false]);
  });

  it("wait until the email is verified", async () => {
    verified.mockResolvedValue(false);

    expect(await getBalance("renter")).toBe(0);
    expect(await spend("a")).toEqual({ status: "no_credits" });
  });

  it("are not granted to a deleted account", async () => {
    fake.insert("deletedAccount", { mark: accountMark("renter") });

    expect(await getBalance("renter")).toBe(0);
    expect(fake.rows("creditEntry")).toEqual([]);
  });
});

describe("spending", () => {
  it("charges 1 credit for a delivered result, once", async () => {
    expect(await spend("a")).toEqual({
      status: "delivered",
      result: "a",
      charge: "credit",
    });
    expect(await spend("a")).toEqual({ status: "delivered", result: "a" });

    expect(await getBalance("renter")).toBe(2);
  });

  it("makes the result while no transaction is open", async () => {
    const delivery = await spend("a", async () =>
      String(fake.hasOpenTransaction()),
    );

    expect(delivery).toMatchObject({ result: "false" });
  });

  it("records a repeated free refinement once", async () => {
    await spend("a", undefined, "shortlist");
    const adjusted = await spend("b", undefined, "shortlist");
    const again = await spend("b", undefined, "shortlist");

    expect(adjusted).toMatchObject({ charge: "refinement" });
    expect(again).not.toHaveProperty("charge");

    expect(await getBalance("renter")).toBe(2);
    expect(fake.rows("creditResult")).toMatchObject([
      { request: "a" },
      { request: "b" },
    ]);
  });

  it("charges nothing without agreement to pay", async () => {
    const produce = vi.fn(async () => "a");

    const delivery = await deliverResult(
      "renter",
      { kind: "comparison", request: "a", pay: false },
      produce,
    );

    expect(delivery).toEqual({ status: "needs_credit" });
    expect(produce).not.toHaveBeenCalled();
    expect(await getBalance("renter")).toBe(3);
  });

  it("charges nothing and frees the credit without a result", async () => {
    expect(await spend("a", async () => null)).toEqual({ status: "no_match" });
    await expect(
      spend("b", async () => {
        throw new Error("run failed");
      }),
    ).rejects.toThrow("run failed");

    expect(await getBalance("renter")).toBe(3);
    expect(fake.rows("creditReservation")).toEqual([]);
  });

  it("includes 3 refinements, then charges again", async () => {
    for (const request of ["a", "b", "c", "d"])
      await spend(request, undefined, "shortlist");
    expect(await getBalance("renter")).toBe(2);

    await spend("e", undefined, "shortlist");

    expect(await getBalance("renter")).toBe(1);
  });

  it("refuses without balance and calls nothing", async () => {
    for (const request of ["a", "b", "c"]) await spend(request);
    const produce = vi.fn(async () => "d");

    expect(await spend("d", produce)).toEqual({ status: "no_credits" });
    expect(produce).not.toHaveBeenCalled();
  });

  it("ignores a reservation left by a run that never ended", async () => {
    await getBalance("renter");
    for (const id of ["a", "b", "c"])
      fake.insert("creditReservation", {
        id,
        ownerId: "renter",
        expiresAt: new Date(0),
      });

    expect(await spend("a")).toMatchObject({ status: "delivered" });
    expect(fake.rows("creditReservation")).toEqual([]);
  });

  it("withholds the result when the balance went while it was made", async () => {
    await getBalance("renter");

    const delivery = await spend("a", async () => {
      fake.insert("creditEntry", { ownerId: "renter", key: "x", amount: -3 });
      return "a";
    });

    expect(delivery).toEqual({ status: "no_credits" });
    expect(await getBalance("renter")).toBe(0);
  });
});

describe("balance history", () => {
  it("shows an account only its own changes, newest first", async () => {
    await spend("a");
    await getBalance("other");

    const history = await getBalanceHistory("renter");

    expect(history.map(({ reason, amount }) => [reason, amount])).toEqual([
      ["comparison", -1],
      ["starting", 3],
    ]);
  });
});
