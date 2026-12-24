// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeDb } from "../../../../../tests/fake-db";
import { GET } from "./route";

const fake = fakeDb();
const user = vi.fn<() => Promise<{ id: string } | null>>();
vi.mock("@/server/db", () => ({ getDb: () => fake.db }));
vi.mock("@/server/auth", () => ({ optionalUser: () => user() }));

const needs = {
  budget: { maxMonthly: 2000, currency: "PEN", priority: "must" },
};

function request(id: string) {
  return GET(new Request("http://localhost/api/searches"), {
    params: Promise.resolve({ id }),
  });
}

let id: string;

beforeEach(() => {
  fake.reset();
  id = fake.insert("search", { ownerId: "owner", needs }).id as string;
});

describe("GET /api/searches/[id]", () => {
  it("returns the search to its owner only", async () => {
    user.mockResolvedValue({ id: "owner" });
    expect((await request(id)).status).toBe(200);

    user.mockResolvedValue({ id: "other" });
    expect((await request(id)).status).toBe(404);
  });

  it("denies a signed-out request", async () => {
    user.mockResolvedValue(null);

    expect((await request(id)).status).toBe(401);
  });
});
