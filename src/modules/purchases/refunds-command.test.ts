// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getBalance } from "@/modules/credits/data";
import { fakeDb } from "../../../tests/fake-db";
import { applyNotice, findOwnPurchase } from "./data";
import { runRefundsCommand } from "./refunds-command";

const fake = fakeDb();
vi.mock("@/server/db", () => ({ getDb: () => fake.db }));
vi.mock("@/server/auth", () => ({ hasVerifiedEmail: async () => true }));

const nothing = { ok: true, lines: ["No hay devoluciones por revisar."] };

function paidPurchase(): string {
  const { id } = fake.insert("purchase", {
    ownerId: "renter",
    credits: 10,
    priceInCentimos: 1000,
    status: "paid",
  });
  fake.insert("creditEntry", {
    ownerId: "renter",
    key: `purchase:${String(id)}`,
    amount: 10,
  });
  return id as string;
}

beforeEach(() => {
  fake.reset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("pnpm refunds list", () => {
  it("says that there is nothing to review", async () => {
    paidPurchase();
    expect(await runRefundsCommand(["list"])).toEqual(nothing);
  });

  it("shows a payment returned in part, whose credits don't change", async () => {
    const purchaseId = paidPurchase();
    await applyNotice({
      noticeId: "one",
      purchaseId,
      status: "partially_refunded",
    });

    const { ok, lines } = await runRefundsCommand(["list"]);

    expect(ok).toBe(true);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain(
      `${purchaseId} · Devuelta en parte · 10 créditos · `,
    );
    expect(await getBalance("renter")).toBe(13);
    expect((await findOwnPurchase("renter", purchaseId))?.status).toBe("paid");
  });

  it("says when a payment returned in part never gave its credits", async () => {
    const { id } = fake.insert("purchase", {
      ownerId: "renter",
      credits: 10,
      priceInCentimos: 1000,
    });
    const purchaseId = id as string;
    await applyNotice({
      noticeId: "1",
      purchaseId,
      status: "partially_refunded",
    });

    const { lines } = await runRefundsCommand(["list"]);

    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("Devuelta en parte, sin créditos");
  });

  it("leaves out a refund while its purchase is charged back", async () => {
    const purchaseId = paidPurchase();
    fake.insert("refund", { purchaseId, updatedAt: new Date() });
    await applyNotice({ noticeId: "1", purchaseId, status: "charged_back" });
    const during = await runRefundsCommand(["list"]);

    await applyNotice({ noticeId: "2", purchaseId, status: "reimbursed" });
    const after = await runRefundsCommand(["list"]);

    expect(during.lines).toEqual(nothing.lines);
    expect(after.lines).toHaveLength(1);
    expect(after.lines[0]).toContain(purchaseId);
  });

  it("leaves out a payment returned in part once its refund completes", async () => {
    const purchaseId = paidPurchase();
    const base = { purchaseId };
    await applyNotice({ ...base, noticeId: "1", status: "partially_refunded" });
    fake.insert("refund", { purchaseId });
    await applyNotice({ ...base, noticeId: "2", status: "refunded" });

    const { lines } = await runRefundsCommand(["list"]);

    expect(lines).toEqual(nothing.lines);
  });
});
