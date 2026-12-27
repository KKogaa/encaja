// @vitest-environment node
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { accountMark } from "@/server/account-mark";
import { fakeDb } from "../../../tests/fake-db";
import { deleteAccountAction } from "./actions";

const fake = fakeDb();
const user = vi.fn<() => Promise<{ id: string }>>();
const deleteUser = vi.fn<(id: string) => Promise<void>>();
vi.mock("@/server/db", () => ({ getDb: () => fake.db }));
vi.mock("@/server/auth", () => ({
  requireUser: () => user(),
  deleteSignInAccount: (id: string) => deleteUser(id),
}));

const tables = readFileSync("prisma/schema.prisma", "utf8")
  .split(/^model /m)
  .slice(1)
  .filter((model) => /^\s+ownerId\s/m.test(model))
  .map((model) => model[0]!.toLowerCase() + model.slice(1, model.indexOf(" ")));

const owners = () =>
  tables.map((table) => fake.rows(table).map(({ ownerId }) => ownerId));

beforeEach(() => {
  fake.reset();
  user.mockReset().mockResolvedValue({ id: "gone" });
  deleteUser.mockReset();
  for (const table of tables)
    fake.rows(table).push({ ownerId: "gone" }, { ownerId: "kept" });
});

describe("deleteAccountAction", () => {
  it("empties every account table of the signed-in renter only and writes the mark", async () => {
    await deleteAccountAction();

    expect(tables.length).toBeGreaterThan(0);
    expect(owners()).toEqual(tables.map(() => ["kept"]));
    expect(fake.rows("deletedAccount")).toMatchObject([
      { mark: accountMark("gone") },
    ]);
    expect(JSON.stringify(fake.rows("deletedAccount"))).not.toContain('"gone"');
    expect(deleteUser).toHaveBeenCalledExactlyOnceWith("gone");
  });

  it("can run twice when a previous Clerk deletion failed", async () => {
    deleteUser.mockRejectedValueOnce(new Error("clerk"));

    await expect(deleteAccountAction()).rejects.toThrow("clerk");
    await deleteAccountAction();

    expect(owners()).toEqual(tables.map(() => ["kept"]));
    expect(fake.rows("deletedAccount")).toHaveLength(1);
    expect(deleteUser).toHaveBeenCalledTimes(2);
  });

  it("keeps the sign-in account when the rows can't be removed", async () => {
    const db = fake.db as { $transaction: () => Promise<void> };
    vi.spyOn(db, "$transaction").mockRejectedValueOnce(new Error("database"));

    await expect(deleteAccountAction()).rejects.toThrow("database");
    expect(fake.rows("deletedAccount")).toEqual([]);
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("removes nothing for a signed-out request", async () => {
    user.mockRejectedValue(new Error("Authentication required"));

    await expect(deleteAccountAction()).rejects.toThrow("Authentication");
    expect(owners()).toEqual(tables.map(() => ["gone", "kept"]));
    expect(fake.rows("deletedAccount")).toEqual([]);
    expect(deleteUser).not.toHaveBeenCalled();
  });
});
