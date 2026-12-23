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
import { getDb } from "@/server/db";
import { fakeNotice } from "@/server/payments/fake";
import type { Notice } from "@/server/payments/provider";
import { buyPackAction } from "./actions";
import { findOwnPurchase, startPurchase } from "./data";
import { finishFakePaymentAction } from "./fake-payment";

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ origin: "http://localhost:3000" }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect ${url}`);
  },
  notFound: () => {
    throw new Error("not found");
  },
}));

const owner = "purchase_owner";
const secret = "only-for-these-tests";
const pack = { credits: 10, priceInCentimos: 1000 };
const setup = {
  PAYMENT_PROVIDER: "fake",
  PAYMENT_NOTICE_SECRET: secret,
  SELLER_NAME: "Vendedor de prueba",
  SELLER_RUC: "00000000000",
  SELLER_ADDRESS: "Dirección de prueba",
  SELLER_EMAIL: "ventas@example.com",
  CREDITS_PACK_SIZE: "10",
  CREDITS_PACK_PRICE_CENTIMOS: "1000",
};

function form(values: Record<string, string | number>) {
  const data = new FormData();
  Object.entries(values).forEach(([name, value]) =>
    data.set(name, String(value)),
  );
  return data;
}

function buy(shown = pack) {
  return buyPackAction(undefined, form(shown));
}

async function purchaseId() {
  await expect(buy()).rejects.toThrow("redirect");
  const { id } = await getDb().purchase.findFirstOrThrow({
    where: { ownerId: owner },
    orderBy: { createdAt: "desc" },
  });
  return id;
}

function notify(notice: Notice, signedWith = secret) {
  return POST(fakeNotice(signedWith, notice));
}

async function creditsAdded() {
  const entries = await getDb().creditEntry.findMany({
    where: { ownerId: owner },
    select: { amount: true },
  });
  return entries.map(({ amount }) => amount);
}

async function statusOf(id: string) {
  return (await findOwnPurchase(owner, id))?.status;
}

describe("buying a pack", () => {
  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "");
    vi.stubEnv("CLERK_SECRET_KEY", "");
    vi.stubEnv("AUTH_DEV_USER_ID", owner);
    Object.entries(setup).forEach(([name, value]) => vi.stubEnv(name, value));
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

  describe("starting", () => {
    it("opens the checkout for the price shown and adds nothing", async () => {
      const id = await purchaseId();

      await expect(buy()).rejects.toThrow(
        "redirect http://localhost:3000/pago-de-prueba?compra=",
      );
      expect(await findOwnPurchase(owner, id)).toMatchObject({
        ...pack,
        status: "pending",
        paidAt: null,
      });
      expect(await creditsAdded()).toEqual([]);
    });

    it("stops when the price changed after it was shown", async () => {
      expect(await buy({ credits: 10, priceInCentimos: 900 })).toBe(
        "price_changed",
      );
      expect(await getDb().purchase.count({ where: { ownerId: owner } })).toBe(
        0,
      );
    });

    it.each(Object.keys(setup))("sells nothing without %s", async (name) => {
      vi.stubEnv(name, "");
      expect(await buy()).toBe("not_for_sale");
    });

    it("sells nothing in production with the fake provider", async () => {
      vi.stubEnv("NODE_ENV", "production");
      vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "");
      const { packOnSale } = await import("./config");

      expect(packOnSale()).toBeUndefined();
      await expect(
        finishFakePaymentAction(form({ purchaseId: "a", status: "paid" })),
      ).rejects.toThrow("not found");
      const notice = {
        noticeId: "n1",
        purchaseId: "a",
        status: "paid",
      } as const;
      expect((await notify(notice)).status).toBe(404);
    });

    it("denies a signed-out request", async () => {
      vi.stubEnv("AUTH_DEV_USER_ID", "");
      await expect(buy()).rejects.toThrow("Authentication");
    });

    it("marks the purchase failed when the provider can't start it", async () => {
      const provider = {
        startPurchase: vi.fn().mockRejectedValue(new Error("offline")),
        confirmNotice: vi.fn(),
        refund: vi.fn(),
      };

      expect(
        await startPurchase(owner, pack, provider, "http://localhost:3000"),
      ).toBeUndefined();
      const { status } = await getDb().purchase.findFirstOrThrow({
        where: { ownerId: owner },
      });
      expect(status).toBe("failed");
    });
  });

  describe("payment notices", () => {
    it("adds the credits once when one notice arrives twice", async () => {
      const id = await purchaseId();
      const notice = {
        noticeId: "n1",
        purchaseId: id,
        status: "paid",
      } as const;

      expect((await notify(notice)).status).toBe(204);
      expect((await notify(notice)).status).toBe(204);

      expect(await creditsAdded()).toEqual([10]);
      const purchase = await findOwnPurchase(owner, id);
      expect(purchase).toMatchObject({ ...pack, status: "paid" });
      expect(purchase?.paidAt).toBeInstanceOf(Date);
    });

    it("adds the credits once for different notices at the same time", async () => {
      const id = await purchaseId();
      const responses = await Promise.all(
        ["n1", "n2", "n3", "n3"].map((noticeId) =>
          notify({ noticeId, purchaseId: id, status: "paid" }),
        ),
      );

      expect(responses.map(({ status }) => status)).toEqual([
        204, 204, 204, 204,
      ]);
      expect(await creditsAdded()).toEqual([10]);
    });

    it("adds nothing for a failed payment, until it is paid", async () => {
      const id = await purchaseId();
      await notify({ noticeId: "n1", purchaseId: id, status: "failed" });
      expect(await statusOf(id)).toBe("failed");
      expect(await creditsAdded()).toEqual([]);

      await notify({ noticeId: "n2", purchaseId: id, status: "paid" });
      expect(await statusOf(id)).toBe("paid");
      expect(await creditsAdded()).toEqual([10]);
    });

    it("keeps a paid purchase paid when a failure arrives late", async () => {
      const id = await purchaseId();
      await notify({ noticeId: "n1", purchaseId: id, status: "paid" });
      await notify({ noticeId: "n2", purchaseId: id, status: "failed" });

      expect(await statusOf(id)).toBe("paid");
      expect(await creditsAdded()).toEqual([10]);
    });

    it("refuses a notice that the provider didn't sign", async () => {
      const id = await purchaseId();
      const forged = await notify(
        { noticeId: "n1", purchaseId: id, status: "paid" },
        "some-other-secret",
      );
      const unsigned = await POST(
        new Request("http://localhost/api/payments/notices", {
          method: "POST",
          body: "{}",
        }),
      );

      expect([forged.status, unsigned.status]).toEqual([400, 400]);
      expect(await statusOf(id)).toBe("pending");
      expect(await creditsAdded()).toEqual([]);
    });

    it("accepts a notice for an unknown purchase without adding credits", async () => {
      const notice = {
        noticeId: "n1",
        purchaseId: "missing",
        status: "paid",
      } as const;
      expect((await notify(notice)).status).toBe(204);
    });

    it("keeps confirming payments after sales stop", async () => {
      const id = await purchaseId();
      vi.stubEnv("CREDITS_PACK_SIZE", "");
      await notify({ noticeId: "n1", purchaseId: id, status: "paid" });

      expect(await creditsAdded()).toEqual([10]);
    });
  });

  it("goes through the test checkout and back to the purchase", async () => {
    const id = await purchaseId();
    await expect(
      finishFakePaymentAction(form({ purchaseId: id, status: "paid" })),
    ).rejects.toThrow(`redirect /compras/${id}`);

    expect(await statusOf(id)).toBe("paid");
  });

  it("hides a purchase from another account", async () => {
    const id = await purchaseId();
    expect(await findOwnPurchase("purchase_other", id)).toBeNull();
  });
});
