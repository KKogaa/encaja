// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { deliverResult, getBalance } from "@/modules/credits/data";
import { fakeProvider } from "@/server/payments/fake";
import {
  RefundRefusedError,
  type RefundResult,
} from "@/server/payments/provider";
import { fakeDb } from "../../../tests/fake-db";
import { applyNotice } from "./data";
import { approveRefund } from "./refunds";

const fake = fakeDb();
vi.mock("@/server/db", () => ({ getDb: () => fake.db }));
vi.mock("@/server/auth", () => ({ hasVerifiedEmail: async () => true }));

const provider = fakeProvider("only-for-these-tests");

function notify(purchaseId: string, status: RefundResult) {
  return applyNotice({ noticeId: crypto.randomUUID(), purchaseId, status });
}

async function buy(): Promise<string> {
  const { id } = fake.insert("purchase", {
    ownerId: "renter",
    credits: 10,
    priceInCentimos: 1000,
    providerReference: "ref",
  });
  const purchaseId = id as string;
  await applyNotice({
    noticeId: crypto.randomUUID(),
    purchaseId,
    status: "paid",
    payment: {
      providerReference: "ref",
      totalInCentimos: 1000,
      paidInCentimos: 1000,
      currency: "PEN",
    },
  });
  return purchaseId;
}

function spend(request: string) {
  return deliverResult(
    "renter",
    { kind: "comparison", request, pay: true },
    async () => request,
  );
}

function failing(error: Error) {
  return {
    ...provider,
    refund: async () => {
      throw error;
    },
  };
}

beforeEach(async () => {
  fake.reset();
  vi.spyOn(console, "error").mockImplementation(() => {});
  await getBalance("renter");
});

describe("refunds", () => {
  it("hold the credits, then remove them once", async () => {
    const id = await buy();

    expect(await approveRefund(id, provider)).toBe("requested");
    expect(await getBalance("renter")).toBe(3);
    await notify(id, "refunded");
    await notify(id, "refunded");

    expect(await getBalance("renter")).toBe(3);
    expect(await approveRefund(id, provider)).toBe("already_refunded");
  });

  it("give the credits back when they fail", async () => {
    const id = await buy();
    await approveRefund(id, provider);

    await notify(id, "refund_failed");

    expect(await getBalance("renter")).toBe(13);
  });

  it("keep holding the credits while the answer is unknown", async () => {
    const id = await buy();

    const outcome = await approveRefund(id, failing(new Error("timeout")));

    expect(outcome).toBe("unconfirmed");
    expect(await getBalance("renter")).toBe(3);
  });

  it("release the credits when the provider refuses", async () => {
    const id = await buy();

    const refused = failing(new RefundRefusedError("too old"));

    expect(await approveRefund(id, refused)).toBe("failed");
    expect(await getBalance("renter")).toBe(13);
  });

  it("call the provider while no transaction is open", async () => {
    const id = await buy();
    const open: boolean[] = [];
    const refund = async () => {
      open.push(fake.hasOpenTransaction());
      throw new RefundRefusedError("too old");
    };

    expect(await approveRefund(id, { ...provider, refund })).toBe("failed");
    expect(open).toEqual([false]);
  });

  it("return only credits that nobody spent", async () => {
    const id = await buy();
    for (const request of ["a", "b", "c", "d"]) await spend(request);

    expect(await approveRefund(id, provider)).toBe("spent");
    expect(await getBalance("renter")).toBe(9);
  });

  it("never leave a negative balance", async () => {
    const id = await buy();
    await approveRefund(id, provider);
    await notify(id, "refund_failed");
    for (const request of ["a", "b", "c", "d"]) await spend(request);

    await notify(id, "refunded");

    expect(await getBalance("renter")).toBe(0);
  });

  it("change nothing when nobody approved them", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const id = await buy();

    await notify(id, "refunded");

    expect(await getBalance("renter")).toBe(13);
  });
});
