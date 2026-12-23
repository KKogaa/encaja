import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { getDb } from "@/server/db";
import {
  assistantRefusal,
  deliverResult,
  getBalance,
  getCredits,
} from "./data";
import type { Db } from "./ledger";

const { getUser } = vi.hoisted(() => ({ getUser: vi.fn() }));
vi.mock("@clerk/nextjs/server", () => ({
  auth: vi.fn(),
  clerkClient: async () => ({ users: { getUser } }),
}));

const owner = "credit_owner";
const other = "credit_other";
const owners = { ownerId: { in: [owner, other] } };

const oneCreditADay = {
  byAssistant: true,
  refusal: (db: Db) => assistantRefusal(db, owner, 1),
  findSaved: async () => undefined,
};

function emails(...statuses: (string | null)[]) {
  getUser.mockResolvedValue({
    emailAddresses: statuses.map((status) => ({
      verification: status && { status },
    })),
  });
}

function run(
  request: string,
  { pay = true, produce = async (): Promise<string | null> => request } = {},
) {
  return deliverResult(owner, { kind: "shortlist", request, pay }, produce);
}

function reservations() {
  return getDb().creditReservation.count({ where: owners });
}

describe("credits", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "publishable");
    vi.stubEnv("CLERK_SECRET_KEY", "secret");
    vi.stubEnv("CREDITS_STARTING", "1");
    getUser.mockReset();
    emails("verified");
  });
  afterEach(async () => {
    vi.unstubAllEnvs();
    await getDb().creditReservation.deleteMany({ where: owners });
    await getDb().creditEntry.deleteMany({ where: owners });
  });
  afterAll(() => getDb().$disconnect());

  describe("starting credits", () => {
    it("are granted once, even to simultaneous requests", async () => {
      vi.stubEnv("CREDITS_STARTING", "5");
      await Promise.all([1, 2, 3].map(() => getBalance(owner)));
      vi.stubEnv("CREDITS_STARTING", "9");

      expect(await getBalance(owner)).toBe(5);
      expect(await getDb().creditEntry.count({ where: owners })).toBe(1);
    });

    it.each([
      ["unset", ""],
      ["invalid", "-2"],
    ])("are 3 when the setting is %s", async (_, value) => {
      vi.stubEnv("CREDITS_STARTING", value);

      expect(await getBalance(owner)).toBe(3);
    });

    it("wait until the email is verified", async () => {
      emails("unverified", null);
      expect(await getBalance(owner)).toBe(0);
      expect(await run("a")).toEqual({ status: "no_credits" });
      emails("unverified", "verified");

      expect(await getBalance(owner)).toBe(1);
    });
  });

  it("spends exactly 1 credit on a delivered result", async () => {
    vi.stubEnv("CREDITS_STARTING", "3");

    expect(await run("a")).toEqual({ status: "delivered", result: "a" });

    expect(await getBalance(owner)).toBe(2);
    expect(await getBalance(other)).toBe(3);
    expect(await reservations()).toBe(0);
  });

  it("charges nothing without agreement to pay", async () => {
    const produce = vi.fn(async () => "a");

    expect(await run("a", { pay: false, produce })).toEqual({
      status: "needs_credit",
    });

    expect(produce).not.toHaveBeenCalled();
    expect(await getBalance(owner)).toBe(1);
  });

  it("includes the same result again and 3 refinements, then asks for a credit", async () => {
    vi.stubEnv("CREDITS_STARTING", "2");
    await run("a");
    await run("b", { pay: false });
    await run("c", { pay: false });
    await run("b", { pay: false });
    expect(await getCredits(owner, "shortlist")).toMatchObject({
      balance: 1,
      freeRefinements: 1,
    });
    await run("d", { pay: false });

    expect(await run("e", { pay: false })).toEqual({ status: "needs_credit" });
    expect(await run("a", { pay: false })).toMatchObject({ result: "a" });
    expect(await getBalance(owner)).toBe(1);
    expect(await run("e")).toMatchObject({ status: "delivered" });
    expect(await getCredits(owner, "shortlist")).toMatchObject({
      balance: 0,
      freeRefinements: 3,
    });
  });

  it("releases the credit when there is no match", async () => {
    expect(await run("a", { produce: async () => null })).toEqual({
      status: "no_match",
    });

    expect(await reservations()).toBe(0);
    expect(await run("a")).toMatchObject({ status: "delivered" });
  });

  it("releases the credit when the run fails", async () => {
    const produce = () => Promise.reject(new Error("no database"));

    await expect(run("a", { produce })).rejects.toThrow("no database");

    expect(await reservations()).toBe(0);
    expect(await getBalance(owner)).toBe(1);
    expect(await run("a")).toMatchObject({ status: "delivered" });
  });

  it("lets only one of two simultaneous runs use the last credit", async () => {
    const bothAnswered = Promise.withResolvers<void>();
    const produce = vi.fn(async () => {
      await bothAnswered.promise;
      return "home";
    });
    const runs = ["a", "b"].map((request) => run(request, { produce }));
    const refused = await Promise.race(runs);
    bothAnswered.resolve();

    expect(refused).toEqual({ status: "busy" });
    expect(
      (await Promise.all(runs)).map(({ status }) => status).sort(),
    ).toEqual(["busy", "delivered"]);
    expect(produce).toHaveBeenCalledOnce();
    expect(await getBalance(owner)).toBe(0);
  });

  it("charges once when the same request arrives twice", async () => {
    vi.stubEnv("CREDITS_STARTING", "3");

    const both = await Promise.all([run("a"), run("a")]);

    expect(both.map(({ status }) => status)).toEqual([
      "delivered",
      "delivered",
    ]);
    expect(await getBalance(owner)).toBe(2);
  });

  it("releases a reservation left by a run that never ended", async () => {
    await getDb().creditReservation.create({
      data: { ownerId: owner, expiresAt: new Date(Date.now() - 1) },
    });

    expect(await run("a")).toMatchObject({ status: "delivered" });
    expect(await reservations()).toBe(0);
  });

  it("withholds the result when its expired reservation was spent elsewhere", async () => {
    const slow = await run("a", {
      produce: async () => {
        await getDb().creditReservation.updateMany({
          where: owners,
          data: { expiresAt: new Date(Date.now() - 1) },
        });
        await deliverResult(
          owner,
          { kind: "comparison", request: "b", pay: true },
          async () => "b",
        );
        return "a";
      },
    });

    expect(slow).toEqual({ status: "no_credits" });
    expect(await getBalance(owner)).toBe(0);
  });

  it("keeps simultaneous assistant calls within the daily limit", async () => {
    vi.stubEnv("CREDITS_STARTING", "5");
    const answered = Promise.withResolvers<void>();
    const save = vi.fn(async () => {});
    const runs = ["a", "b", "c"].map((request) =>
      deliverResult(
        owner,
        { kind: "shortlist", request, pay: true },
        async () => {
          await answered.promise;
          return request;
        },
        { ...oneCreditADay, save },
      ),
    );
    await Promise.race(runs);
    answered.resolve();

    const statuses = (await Promise.all(runs)).map(({ status }) => status);
    expect(statuses.sort()).toEqual(["busy", "busy", "delivered"]);
    expect(save).toHaveBeenCalledOnce();
    expect(await getBalance(owner)).toBe(4);
  });

  it("withholds the result when the assistant's limit was spent elsewhere", async () => {
    vi.stubEnv("CREDITS_STARTING", "5");
    const assistant = { ...oneCreditADay, save: async () => {} };
    const slow = await deliverResult(
      owner,
      { kind: "shortlist", request: "a", pay: true },
      async () => {
        await getDb().creditReservation.updateMany({
          where: owners,
          data: { expiresAt: new Date(Date.now() - 1) },
        });
        await deliverResult(
          owner,
          { kind: "comparison", request: "b", pay: true },
          async () => "b",
          assistant,
        );
        return "a";
      },
      assistant,
    );

    expect(slow).toEqual({ status: "daily_limit" });
    expect(await getBalance(owner)).toBe(4);
  });
});
