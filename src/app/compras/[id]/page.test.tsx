// @vitest-environment node
import { renderToReadableStream } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import { fakeDb } from "../../../../tests/fake-db";
import PurchasePage from "./page";

const fake = fakeDb();
vi.mock("@/server/db", () => ({ getDb: () => fake.db }));
vi.mock("@/server/auth", () => ({
  optionalUser: async () => ({ id: "renter" }),
  hasVerifiedEmail: async () => true,
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  notFound: () => {
    throw new Error("not found");
  },
}));
vi.mock("@/modules/purchases/config", () => ({
  packsOnSale: () => undefined,
  seller: () => ({
    name: "Vendedor Inventado S.A.C.",
    ruc: "20000000001",
    email: "ventas@example.com",
  }),
}));

function insertPaid(ownerId: string) {
  const { id } = fake.insert("purchase", {
    ownerId,
    credits: 10,
    priceInCentimos: 1000,
    status: "paid",
    paidAt: new Date("2027-01-06T15:00:00Z"),
    returnPath: "/alertas",
  });
  fake.insert("creditEntry", { ownerId, key: `purchase:${id}`, amount: 10 });
  return id as string;
}

async function read(id: string, query: Record<string, string> = {}) {
  const page = await PurchasePage({
    params: Promise.resolve({ id }),
    searchParams: Promise.resolve(query),
  });
  const stream = await renderToReadableStream(page);
  await stream.allReady;
  return (await new Response(stream).text()).replaceAll("<!-- -->", "");
}

beforeEach(() => fake.reset());

it("says what a paid purchase added and leads back", async () => {
  const html = await read(insertPaid("renter"));

  expect(html).toContain("Agregamos 10 créditos. Ahora tienes 13.");
  expect(html).toContain("Volver a mis alertas");
  expect(html).toContain("Pedir devolución");
});

it("offers no refund once its credits were spent", async () => {
  const id = insertPaid("renter");
  fake.insert("creditEntry", {
    ownerId: "renter",
    key: "shortlist:1",
    amount: -4,
  });

  const html = await read(id);

  expect(html).toContain("Ahora tienes 9.");
  expect(html).not.toContain("Pedir devolución");
});

it("shows the ledger's state whatever the return URL says", async () => {
  const { id } = fake.insert("purchase", {
    ownerId: "renter",
    credits: 10,
    priceInCentimos: 1000,
    status: "pending",
  });

  const html = await read(id as string, {
    status: "approved",
    collection_status: "approved",
  });

  expect(html).toContain("Pago pendiente");
});

it("doesn't show someone else's purchase", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  await expect(read(insertPaid("other"))).rejects.toThrow("not found");
});
