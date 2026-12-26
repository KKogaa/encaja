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
