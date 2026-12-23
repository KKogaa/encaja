import { execFileSync } from "node:child_process";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { POST } from "@/app/api/payments/notices/route";
import {
  deliverResult,
  getBalance,
  getBalanceHistory,
} from "@/modules/credits/data";
import { getDb } from "@/server/db";
import { fakeNotice, fakeProvider } from "@/server/payments/fake";
import { RefundRefusedError, type Notice } from "@/server/payments/provider";
import { findOwnPurchase } from "./data";
import { approveRefund } from "./refunds";
import { runRefundsCommand } from "./refunds-command";

const owner = "refund_owner";
const secret = "only-for-these-tests";
const provider = fakeProvider(secret);

async function notify(
  purchaseId: string,
  status: Notice["status"],
  noticeId: string = crypto.randomUUID(),
) {
  const notice = fakeNotice(secret, { noticeId, purchaseId, status });
  expect((await POST(notice)).status).toBe(204);
}

async function buy(credits = 10): Promise<string> {
  const { id } = await getDb().purchase.create({
    data: {
      ownerId: owner,
      credits,
      priceInCentimos: 1000,
      providerReference: "ref",
    },
  });
  await notify(id, "paid");
  return id;
}

function spend(request: string, produce = async () => request) {
  return deliverResult(
    owner,
    { kind: "comparison", request, pay: true },
    produce,
  );
}

async function amounts() {
  return (await getBalanceHistory(owner)).map(({ amount }) => amount);
}

async function statusOf(id: string) {
  return (await findOwnPurchase(owner, id))?.status;
}

describe("refunds", () => {
  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "");
    vi.stubEnv("CLERK_SECRET_KEY", "");
    vi.stubEnv("CREDITS_STARTING", "0");
    vi.stubEnv("PAYMENT_PROVIDER", "fake");
    vi.stubEnv("PAYMENT_NOTICE_SECRET", secret);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(async () => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    await getDb().purchase.deleteMany({ where: { ownerId: owner } });
    await getDb().creditEntry.deleteMany({ where: { ownerId: owner } });
  });
  afterAll(() => getDb().$disconnect());

  it("removes the credits once, however many notices arrive", async () => {
    const id = await buy();
    expect(await approveRefund(id, provider)).toBe("requested");

    await Promise.all([
      notify(id, "refunded", "r1"),
      notify(id, "refunded", "r1"),
      notify(id, "refunded", "r2"),
      notify(id, "refunded", "r3"),
    ]);
    await notify(id, "refunded", "r1");
    await notify(id, "refund_failed", "r4");

    expect(await amounts()).toEqual([-10, 10]);
    expect(await getBalance(owner)).toBe(0);
    expect(await statusOf(id)).toBe("refund_completed");
    expect(await approveRefund(id, provider)).toBe("already_refunded");
  });

  it("holds the credits, without a ledger entry, until it completes", async () => {
    const id = await buy();
    await approveRefund(id, provider);

    expect(await statusOf(id)).toBe("refund_pending");
    expect(await amounts()).toEqual([10]);
    expect(await getBalance(owner)).toBe(0);
    expect(await spend("a")).toEqual({ status: "no_credits" });
  });

  it("leaves the balance unchanged and flags the case when it fails", async () => {
    const id = await buy();
    await approveRefund(id, provider);
    await notify(id, "refund_failed");

    expect(await amounts()).toEqual([10]);
    expect(await getBalance(owner)).toBe(10);
    expect(await statusOf(id)).toBe("refund_failed");
    const { lines } = await runRefundsCommand(["list"]);
    expect(lines.join()).toContain(`${id} · Devolución fallida · 10 créditos`);
  });

  it("keeps holding the credits when the provider's answer is unknown", async () => {
    const id = await buy();
    const refund = vi.fn().mockRejectedValueOnce(new Error("timeout"));
    const unstable = { ...provider, refund };

    expect(await approveRefund(id, unstable)).toBe("unconfirmed");
    expect(await statusOf(id)).toBe("refund_pending");
    expect(await spend("a")).toEqual({ status: "no_credits" });

    expect(await approveRefund(id, unstable)).toBe("requested");
    expect(refund).toHaveBeenCalledTimes(2);
    await notify(id, "refunded");
    expect(await amounts()).toEqual([-10, 10]);
  });

  it("flags the case when the provider refuses the request", async () => {
    const id = await buy();
    const refund = vi.fn().mockRejectedValue(new RefundRefusedError("closed"));

    expect(await approveRefund(id, { ...provider, refund })).toBe("failed");
    expect(await getBalance(owner)).toBe(10);
    expect(await statusOf(id)).toBe("refund_failed");
  });

  it("can be approved again after it failed", async () => {
    const id = await buy();
    await approveRefund(id, provider);
    await notify(id, "refund_failed");

    expect(await approveRefund(id, provider)).toBe("requested");
    await notify(id, "refunded");
    expect(await amounts()).toEqual([-10, 10]);
  });

  it("never leaves a negative balance when it completes after failing", async () => {
    const id = await buy();
    await approveRefund(id, provider);
    await notify(id, "refund_failed");
    await spend("a");
    await notify(id, "refunded");

    expect(await amounts()).toEqual([-9, -1, 10]);
    expect(await getBalance(owner)).toBe(0);
  });

  it("removes nothing when it completes after everything was spent", async () => {
    const id = await buy(1);
    await approveRefund(id, provider);
    await notify(id, "refund_failed");
    await spend("a");
    await notify(id, "refunded");

    expect(await amounts()).toEqual([-1, 1]);
    expect(await getBalance(owner)).toBe(0);
    expect(await statusOf(id)).toBe("refund_completed");
  });

  it("returns only credits that nobody spent or is spending", async () => {
    const id = await buy();
    await spend("a", async () => {
      expect(await approveRefund(id, provider)).toBe("spent");
      return "a";
    });

    expect(await approveRefund(id, provider)).toBe("spent");
    expect(await getBalance(owner)).toBe(9);
    expect(await statusOf(id)).toBe("paid");
  });

  it("returns one of two packs and keeps the other", async () => {
    const [first] = [await buy(), await buy()];
    await spend("a");

    expect(await approveRefund(first, provider)).toBe("requested");
    await notify(first, "refunded");
    expect(await getBalance(owner)).toBe(9);
  });

  it("changes nothing for a refund that nobody approved", async () => {
    const id = await buy();
    await notify(id, "refunded");

    expect(await amounts()).toEqual([10]);
    expect(await statusOf(id)).toBe("paid");
  });

  describe("the owner's command", () => {
    it("approves a refund and lists it until it completes", async () => {
      const id = await buy();
      const approved = await runRefundsCommand(["approve", id]);
      expect(approved).toEqual({
        ok: true,
        lines: [
          "Devolución pedida. Se completa cuando el proveedor la confirme.",
        ],
      });
      expect((await runRefundsCommand(["list"])).lines.join()).toContain(id);

      await notify(id, "refunded");
      expect((await runRefundsCommand(["list"])).lines.join()).not.toContain(
        id,
      );
    });

    it("runs from the terminal", async () => {
      const id = await buy();
      await approveRefund(id, provider);
      const output = execFileSync("pnpm", ["-s", "refunds", "list"], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      });
      expect(output).toContain(`${id} · Devolución en curso`);
    });

    it("refuses an unknown or unpaid purchase", async () => {
      const { id } = await getDb().purchase.create({
        data: { ownerId: owner, credits: 10, priceInCentimos: 1000 },
      });
      expect(await runRefundsCommand(["approve", "missing"])).toEqual({
        ok: false,
        lines: ["No hay una compra con ese número."],
      });
      expect(await runRefundsCommand(["approve", id])).toEqual({
        ok: false,
        lines: ["Esa compra no está pagada."],
      });
    });

    it("does nothing without a provider", async () => {
      const id = await buy();
      vi.stubEnv("PAYMENT_PROVIDER", "");
      const { ok } = await runRefundsCommand(["approve", id]);
      expect(ok).toBe(false);
      expect(await statusOf(id)).toBe("paid");
    });
  });

  it("shows each balance change with its reason, newest first, to its owner only", async () => {
    vi.stubEnv("CREDITS_STARTING", "3");
    await getBalance(owner);
    const id = await buy();
    await spend("a");
    await approveRefund(id, provider);
    await notify(id, "refunded");

    const history = await getBalanceHistory(owner);
    expect(history.map(({ reason, amount }) => [reason, amount])).toEqual([
      ["refund", -10],
      ["comparison", -1],
      ["purchase", 10],
      ["starting", 3],
    ]);
    expect(history[0]?.createdAt).toBeInstanceOf(Date);
    vi.stubEnv("CREDITS_STARTING", "0");
    expect(await getBalanceHistory("refund_other")).toEqual([]);
    await getDb().creditEntry.deleteMany({
      where: { ownerId: "refund_other" },
    });
  });
});
