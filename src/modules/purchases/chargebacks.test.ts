// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  deliverResult,
  getBalance,
  getBalanceHistory,
} from "@/modules/credits/data";
import { fakeProvider } from "@/server/payments/fake";
import type { NoticeStatus } from "@/server/payments/provider";
import { fakeDb } from "../../../tests/fake-db";
import { applyNotice, findOwnPurchase } from "./data";
import { approveRefund } from "./refunds";

const fake = fakeDb();
vi.mock("@/server/db", () => ({ getDb: () => fake.db }));
vi.mock("@/server/auth", () => ({ hasVerifiedEmail: async () => true }));

const provider = fakeProvider("only-for-these-tests");

function order(): string {
  return fake.insert("purchase", {
    ownerId: "renter",
    credits: 10,
    priceInCentimos: 1000,
    providerReference: "ref",
  }).id as string;
}

function notify(
  purchaseId: string,
  status: NoticeStatus,
  noticeId: string = crypto.randomUUID(),
) {
  if (status !== "paid") return applyNotice({ noticeId, purchaseId, status });
  const payment = {
    providerReference: "ref",
    totalInCentimos: 1000,
    paidInCentimos: 1000,
    currency: "PEN",
  };
  return applyNotice({ noticeId, purchaseId, status, payment });
}

async function buy(): Promise<string> {
  const id = order();
  await notify(id, "paid");
  return id;
}

async function spend(count: number) {
  for (let request = 0; request < count; request++)
    await deliverResult(
      "renter",
      { kind: "comparison", request: String(request), pay: true },
      async () => request,
    );
}

const balance = () => getBalance("renter");
const statusOf = async (id: string) =>
  (await findOwnPurchase("renter", id))?.status;

beforeEach(async () => {
  fake.reset();
  vi.spyOn(console, "error")
    .mockReset()
    .mockImplementation(() => {});
  vi.spyOn(console, "warn")
    .mockReset()
    .mockImplementation(() => {});
  await balance();
});

describe("a chargeback", () => {
  it("removes the credits once", async () => {
    const id = await buy();

    await notify(id, "charged_back", "in process");
    await notify(id, "charged_back", "in process");
    await notify(id, "charged_back", "settled");

    expect(await balance()).toBe(3);
    expect(await statusOf(id)).toBe("charged_back");
  });

  it("never leaves a negative balance", async () => {
    const id = await buy();
    await spend(5);

    await notify(id, "charged_back");

    expect(await balance()).toBe(0);
  });

  it("keeps the credits out when an older payment notice arrives", async () => {
    const id = order();
    await notify(id, "charged_back");

    await notify(id, "paid");

    expect(await balance()).toBe(3);
    expect(await statusOf(id)).toBe("charged_back");
  });

  it("can't be refunded too", async () => {
    const id = await buy();
    await notify(id, "charged_back");

    expect(await approveRefund(id, provider)).toBe("charged_back");
    expect(await balance()).toBe(3);
  });

  it("shows its changes in the history with reasons that already existed", async () => {
    const id = await buy();
    await notify(id, "charged_back");
    await notify(id, "reimbursed");

    const history = await getBalanceHistory("renter");

    const changes = history.map(({ reason, amount }) => [reason, amount]);
    expect(changes).toHaveLength(4);
    expect(changes).toEqual(
      expect.arrayContaining([
        ["refund", -10],
        ["purchase", 10],
      ]),
    );
  });
});

describe("a chargeback that ends in the seller's favour", () => {
  it("gives the credits back once", async () => {
    const id = await buy();
    await notify(id, "charged_back");

    await notify(id, "reimbursed");
    await notify(id, "reimbursed");

    expect(await balance()).toBe(13);
    expect(await statusOf(id)).toBe("paid");
  });

  it("gives back only what was removed", async () => {
    const id = await buy();
    await spend(5);
    await notify(id, "charged_back");

    await notify(id, "reimbursed");

    expect(await balance()).toBe(8);
  });

  it("stays closed when an older chargeback notice arrives", async () => {
    const id = await buy();

    await notify(id, "reimbursed");
    await notify(id, "charged_back");

    expect(await balance()).toBe(13);
    expect(await statusOf(id)).toBe("paid");
  });

  it("logs a purchase that never got its credits", async () => {
    const id = order();
    await notify(id, "charged_back");

    await notify(id, "reimbursed");

    expect(await balance()).toBe(3);
    expect(console.error).toHaveBeenCalledWith(expect.any(String), id);
  });
});

describe("a chargeback during a refund", () => {
  it.each<[string, NoticeStatus[]]>([
    ["alone", ["charged_back"]],
    ["before the refund completes", ["charged_back", "refunded"]],
    ["after the refund completes", ["refunded", "charged_back"]],
    ["before the refund fails", ["charged_back", "refund_failed"]],
  ])("removes the credits only once: %s", async (_case, notices) => {
    const id = await buy();
    await approveRefund(id, provider);

    for (const status of notices) await notify(id, status);

    expect(await balance()).toBe(3);
    expect(await statusOf(id)).toBe("charged_back");
  });

  it.each<[string, NoticeStatus[]]>([
    ["before", ["refunded", "charged_back", "reimbursed"]],
    ["during", ["charged_back", "refunded", "reimbursed"]],
    ["after", ["charged_back", "reimbursed", "refunded"]],
  ])(
    "gives nothing back when the refund completed %s it",
    async (_case, notices) => {
      const id = await buy();
      await approveRefund(id, provider);

      for (const status of notices) await notify(id, status);

      expect(await balance()).toBe(3);
      expect(await statusOf(id)).toBe("refund_completed");
    },
  );

  it("holds the credits again while the refund stays in process", async () => {
    const id = await buy();
    await approveRefund(id, provider);
    await notify(id, "charged_back");

    await notify(id, "reimbursed");

    expect(await balance()).toBe(3);
    expect(await statusOf(id)).toBe("refund_pending");
  });
});
