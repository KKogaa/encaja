// @vitest-environment node
import { ClerkAPIResponseError } from "@clerk/nextjs/errors";
import { renderToReadableStream } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { fakeDb } from "../../../tests/fake-db";
import { noCredits } from "@/modules/credits/labels";
import AccountPage from "./page";

const fake = fakeDb();
vi.mock("@/server/db", () => ({ getDb: () => fake.db }));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@clerk/nextjs/server", () => ({
  auth: async () => ({ userId: "user_gone" }),
  clerkClient: async () => ({
    users: {
      getUser: async () => {
        throw new ClerkAPIResponseError("Not found", {
          data: [],
          status: 404,
        });
      },
    },
  }),
}));

it("grants nothing to a deleted user whose session is still open", async () => {
  vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "set");
  vi.stubEnv("CLERK_SECRET_KEY", "set");

  const stream = await renderToReadableStream(await AccountPage());
  await stream.allReady;

  const page = await new Response(stream).text();
  expect(page).toContain(noCredits);
  expect(page).not.toContain("cuesta");
  expect(fake.rows("creditEntry")).toEqual([]);
});

it.each([
  ["pending", true],
  ["failed", false],
])("shows a latest purchase that is %s at the top: %s", async (status, is) => {
  vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "set");
  vi.stubEnv("CLERK_SECRET_KEY", "set");
  fake.reset();
  fake.insert("purchase", {
    ownerId: "user_gone",
    credits: 10,
    priceInCentimos: 1000,
    status,
  });

  const stream = await renderToReadableStream(await AccountPage());
  await stream.allReady;
  const html = await new Response(stream).text();

  expect(html.includes("No agregamos créditos.")).toBe(is);
});

it("labels assistant shortlist charges in the balance history", async () => {
  vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "set");
  vi.stubEnv("CLERK_SECRET_KEY", "set");
  fake.reset();
  fake.insert("creditEntry", {
    ownerId: "user_gone",
    key: "shortlist:assistant:a",
    amount: -1,
    byAssistant: true,
  });

  const stream = await renderToReadableStream(await AccountPage());
  await stream.allReady;
  const html = await new Response(stream).text();

  expect(html).toContain("Búsqueda de tu asistente");
});
