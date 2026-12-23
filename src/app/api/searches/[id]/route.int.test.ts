import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { saveNeedsAction } from "@/modules/needs/actions";
import { getDb } from "@/server/db";
import { GET } from "./route";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const needs = {
  budget: { maxMonthly: 2500, currency: "PEN", priority: "must" },
  districts: { slugs: ["miraflores"], priority: "must" },
};
const owners = ["search_owner", "search_other"];

function signIn(id: string) {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "");
  vi.stubEnv("CLERK_SECRET_KEY", "");
  vi.stubEnv("AUTH_DEV_USER_ID", id);
}

async function ownSearchId() {
  signIn("search_owner");
  await saveNeedsAction(needs);
  const { id } = await getDb().search.findUniqueOrThrow({
    where: { ownerId: "search_owner" },
  });
  return id;
}

function request(id: string) {
  return GET(new Request("http://localhost/api/searches"), {
    params: Promise.resolve({ id }),
  });
}

describe("GET /api/searches/[id]", () => {
  afterEach(async () => {
    vi.unstubAllEnvs();
    await getDb().search.deleteMany({ where: { ownerId: { in: owners } } });
  });
  afterAll(() => getDb().$disconnect());

  it("returns the search to its owner", async () => {
    const id = await ownSearchId();

    const response = await request(id);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ search: { id, needs } });
  });

  it("answers 404 to another account", async () => {
    const id = await ownSearchId();
    signIn("search_other");

    expect((await request(id)).status).toBe(404);
  });

  it("denies a signed-out request and save", async () => {
    const id = await ownSearchId();
    signIn("");

    expect((await request(id)).status).toBe(401);
    await expect(saveNeedsAction(needs)).rejects.toThrow("Authentication");
  });
});
