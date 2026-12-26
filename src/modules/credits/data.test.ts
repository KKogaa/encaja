// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { accountMark } from "@/server/account-mark";
import { fakeDb } from "../../../tests/fake-db";
import {
  assistantRefusal,
  deliverResult,
  getBalance,
  getBalanceHistory,
  getCredits,
  hasOpened,
  type LimitedCall,
} from "./data";
import type { Db } from "./ledger";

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

const byAssistant: LimitedCall<string> = {
  byAssistant: true,
  refusal: async () => undefined,
  findSaved: async () => undefined,
  save: async () => {},
};

function openFromAssistant(request: string) {
  return deliverResult(
    "renter",
    { kind: "assistant_shortlist", request, pay: true },
    async () => request,
    byAssistant,
  );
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

describe("lists opened by the assistant", () => {
  it("pays 10 lists with 1 credit, then charges again", async () => {
    const charges = [];
    for (const request of "abcdefghijk") {
      const delivery = await openFromAssistant(request);
      charges.push(
        delivery.status === "delivered" ? delivery.charge : delivery.status,
      );
    }

    expect(charges).toEqual([
      "credit",
      ...Array(9).fill("refinement"),
      "credit",
    ]);
    expect(await getBalance("renter")).toBe(1);
  });

  it("uses a list left with no balance", async () => {
    await openFromAssistant("a");
    for (const request of ["x", "y"]) await spend(request);

    expect(await openFromAssistant("b")).toMatchObject({
      status: "delivered",
      charge: "refinement",
    });
    expect(await getBalance("renter")).toBe(0);
    expect(await getCredits("renter", "assistant_shortlist")).toMatchObject({
      freeRefinements: 8,
    });
  });

  it("uses nothing for a list paid on the site, and still charges a new one", async () => {
    await spend("a", undefined, "shortlist");

    expect(await openFromAssistant("a")).toEqual({
      status: "delivered",
      result: "a",
    });
    expect(await hasOpened("renter", "assistant_shortlist", "a")).toBe(true);
    expect(await getCredits("renter", "assistant_shortlist")).toMatchObject({
      freeRefinements: 0,
    });
    expect(await openFromAssistant("b")).toMatchObject({ charge: "credit" });
    expect(await getBalance("renter")).toBe(1);
  });

  it("opens neither the site's list nor its included changes", async () => {
    await spend("a", undefined, "shortlist");
    const site = await getCredits("renter", "shortlist");

    await openFromAssistant("b");

    expect(await getCredits("renter", "shortlist")).toEqual({
      ...site,
      balance: site.balance - 1,
    });
    expect(await hasOpened("renter", "shortlist", "b")).toBe(false);
    expect(await spend("b", undefined, "shortlist")).toMatchObject({
      charge: "refinement",
    });
    expect(await getBalance("renter")).toBe(1);
  });

  it("asks the site's own price for a list the assistant paid", async () => {
    await openFromAssistant("a");

    expect(await spend("a", undefined, "shortlist")).toMatchObject({
      charge: "credit",
    });
    expect(await getBalance("renter")).toBe(1);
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

  it("marks what the assistant opened, before and after its own price", async () => {
    await getBalance("renter");
    fake.insert("creditEntry", {
      ownerId: "renter",
      key: "shortlist:old",
      amount: -1,
      byAssistant: true,
      createdAt: new Date(0),
    });
    await openFromAssistant("a");
    await spend("b", undefined, "shortlist");

    const history = await getBalanceHistory("renter");

    expect(
      history
        .map(({ reason, amount, byAssistant }) => [reason, amount, byAssistant])
        .toSorted(),
    ).toEqual([
      ["shortlist", -1, false],
      ["shortlist", -1, true],
      ["shortlist", -1, true],
      ["starting", 3, false],
    ]);
  });
});

describe("the assistant's daily limit", () => {
  const spent = (byAssistant: boolean, key: string) =>
    fake.insert("creditEntry", {
      ownerId: "owner",
      key,
      amount: -1,
      byAssistant,
    });

  it("counts only what the assistant spent", async () => {
    const db = fake.db as Db;
    spent(false, "site");
    expect(await assistantRefusal(db, "owner", 1)).toBeUndefined();

    spent(true, "assistant");

    expect(await assistantRefusal(db, "owner", 1)).toBe("daily_limit");
  });
});
