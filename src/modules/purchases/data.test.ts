// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/payments/notices/route";
import { getBalance } from "@/modules/credits/data";
import { fakeNotice, fakeProvider } from "@/server/payments/fake";
import type { Notice } from "@/server/payments/provider";
import { fakeDb } from "../../../tests/fake-db";
import { findOwnPurchase, listOwnPurchases, startPurchase } from "./data";

const fake = fakeDb();
vi.mock("@/server/db", () => ({ getDb: () => fake.db }));
vi.mock("@/server/auth", () => ({ hasVerifiedEmail: async () => true }));

const secret = "only-for-these-tests";
const provider = fakeProvider(secret);
const pack = { credits: 10, priceInCentimos: 1000 };

function buy() {
  return fake.insert("purchase", { ownerId: "renter", ...pack }).id as string;
}

async function notify(
  purchaseId: string,
  status: Notice["status"],
  noticeId: string = crypto.randomUUID(),
  signedWith = secret,
) {
  const notice = { noticeId, purchaseId, status };
  return (await POST(fakeNotice(signedWith, notice))).status;
}

beforeEach(() => {
  fake.reset();
  vi.stubEnv("PAYMENT_PROVIDER", "fake");
  vi.stubEnv("PAYMENT_NOTICE_SECRET", secret);
});

describe("starting a purchase", () => {
  it("opens the checkout and adds no credits", async () => {
    const url = await startPurchase("renter", pack, provider, "http://a.test");

    expect(url).toContain("/pago-de-prueba?compra=");
    expect(await getBalance("renter")).toBe(3);
  });

  it("calls the provider while no transaction is open", async () => {
    const open: boolean[] = [];
    const watched: typeof provider = {
      ...provider,
      startPurchase: async (input) => {
        open.push(fake.hasOpenTransaction());
        return provider.startPurchase(input);
      },
    };

    await startPurchase("renter", pack, watched, "http://a.test");

    expect(open).toEqual([false]);
    expect(fake.rows("purchase")).toMatchObject([
      { status: "pending", providerReference: expect.any(String) },
    ]);
  });

  it("marks the purchase failed when the provider can't start it", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = {
      ...provider,
      startPurchase: async () => {
        throw new Error("down");
      },
    };

    const url = await startPurchase("renter", pack, broken, "http://a.test");

    expect(url).toBeUndefined();
    expect(await listOwnPurchases("renter")).toMatchObject([
      { status: "failed" },
    ]);
  });
});

describe("payment notices", () => {
  it("add the credits once, however many arrive", async () => {
    const id = buy();

    await notify(id, "paid", "one");
    await notify(id, "paid", "one");
    await notify(id, "paid", "two");

    expect(await getBalance("renter")).toBe(13);
  });

  it("are processed once when the same id names two purchases", async () => {
    const first = buy();
    const second = buy();

    expect(await notify(first, "paid", "one")).toBe(204);
    expect(await notify(second, "paid", "one")).toBe(204);

    expect(await getBalance("renter")).toBe(13);
    expect(await findOwnPurchase("renter", second)).toMatchObject({
      status: "pending",
    });
  });

  it("add nothing for a failure, until it is paid", async () => {
    const id = buy();

    await notify(id, "failed");
    expect(await getBalance("renter")).toBe(3);
    await notify(id, "paid");
    await notify(id, "failed");

    expect(await getBalance("renter")).toBe(13);
    expect(await findOwnPurchase("renter", id)).toMatchObject({
      status: "paid",
    });
  });

  it("are refused when the provider didn't sign them", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const id = buy();

    const status = await notify(id, "paid", "one", "another-secret-value");

    expect(status).toBeGreaterThanOrEqual(400);
    expect(await getBalance("renter")).toBe(3);
  });

  it("add nothing for an unknown purchase", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});

    expect(await notify("gone", "paid")).toBe(204);
    expect(fake.rows("creditEntry")).toEqual([]);
  });
});

it("hides a purchase from another account", async () => {
  const id = buy();

  expect(await findOwnPurchase("other", id)).toBeNull();
  expect(await listOwnPurchases("other")).toEqual([]);
});
