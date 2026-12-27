// @vitest-environment node
import { ClerkAPIResponseError } from "@clerk/nextjs/errors";
import { renderToReadableStream } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { fakeDb } from "../../../tests/fake-db";
import { noCredits } from "@/modules/credits/labels";
import { nothingStated } from "@/modules/listings/correct-facts";
import { nothingStatedForSale } from "@/modules/listings/sale-listing";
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

it.each(["on", "off"])(
  "with assistant access %s, leaves Salir to the top bar",
  async (access) => {
    vi.stubEnv("ASSISTANT_ACCESS", access);
    vi.stubEnv("ASSISTANT_URL", "https://example.test/api/mcp");
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "set");
    vi.stubEnv("CLERK_SECRET_KEY", "set");
    fake.reset();

    const stream = await renderToReadableStream(await AccountPage());
    await stream.allReady;
    const html = await new Response(stream).text();

    expect(html).not.toContain("Salir");
  },
);

it("counts saved adverts of both kinds on the way to them", async () => {
  vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "set");
  vi.stubEnv("CLERK_SECRET_KEY", "set");
  fake.reset();

  const stream = await renderToReadableStream(await AccountPage());
  await stream.allReady;
  const html = await new Response(stream).text();

  expect(html).toContain('href="/avisos"');
  expect(html).toContain("Ninguno guardado");
  expect(html).toContain('href="/comparar"');
});

it.each([
  [["listing"], "1 guardado"],
  [["listing", "saleListing"], "2 guardados"],
])("counts the adverts saved in %j", async (tables, count) => {
  vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "set");
  vi.stubEnv("CLERK_SECRET_KEY", "set");
  fake.reset();
  for (const table of tables) {
    fake.insert(table, {
      ownerId: "user_gone",
      facts: table === "listing" ? nothingStated : nothingStatedForSale,
      providedByRenter: [],
      source: "pasted",
      permission: "none",
      sourceUrl: null,
    });
  }

  const stream = await renderToReadableStream(await AccountPage());
  await stream.allReady;
  const html = await new Response(stream).text();

  expect(html).toContain(count);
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

it("hides the assistants section while assistant access is off", async () => {
  vi.stubEnv("ASSISTANT_ACCESS", "off");
  vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "set");
  vi.stubEnv("CLERK_SECRET_KEY", "set");
  fake.reset();

  const stream = await renderToReadableStream(await AccountPage());
  await stream.allReady;
  const html = await new Response(stream).text();

  expect(html).not.toContain("Tus asistentes de IA");
});

it("shows the daily limit control and no key when assistant access is on", async () => {
  vi.stubEnv("ASSISTANT_ACCESS", "on");
  vi.stubEnv("ASSISTANT_URL", "https://encaja.example.pe/api/mcp");
  vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "set");
  vi.stubEnv("CLERK_SECRET_KEY", "set");
  fake.reset();

  const stream = await renderToReadableStream(await AccountPage());
  await stream.allReady;
  const html = await new Response(stream).text();

  expect(html).toContain("Tus asistentes de IA");
  expect(html).toContain("Todavía no conectas ninguno.");
  expect(html).toContain('id="daily-limit"');
  expect(html).toContain("1 crédito paga 10 listas nuevas.");
  expect(html).not.toContain("Clave");
});

it("lists connected assistants with the shared daily limit", async () => {
  vi.stubEnv("ASSISTANT_ACCESS", "on");
  vi.stubEnv("ASSISTANT_URL", "https://encaja.example.pe/api/mcp");
  vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "set");
  vi.stubEnv("CLERK_SECRET_KEY", "set");
  fake.reset();
  fake.insert("connectedAssistant", {
    ownerId: "user_gone",
    clientId: "https://claude.ai/client.json",
    name: "Claude",
    disconnectedAt: null,
    lastUsedAt: new Date(),
  });
  fake.insert("connectedAssistant", {
    ownerId: "user_gone",
    clientId: "https://chatgpt.com/client.json",
    name: "ChatGPT",
    disconnectedAt: null,
    lastUsedAt: new Date("2026-12-19T15:00:00Z"),
  });

  const stream = await renderToReadableStream(await AccountPage());
  await stream.allReady;
  const html = await new Response(stream).text();

  expect(html).toContain("Claude");
  expect(html).toContain("claude.ai");
  expect(html).toContain("ChatGPT");
  expect(html).toContain("chatgpt.com");
  expect(html).toContain("Pueden gastar al día, entre todos");
  expect(html).not.toContain("Clave");
});
