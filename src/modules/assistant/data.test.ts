// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { assistantRefusal } from "@/modules/credits/data";
import type { Db } from "@/modules/credits/ledger";
import { fakeDb } from "../../../tests/fake-db";
import { createToken, findTokenOwner, revokeToken } from "./data";

const fake = fakeDb();
vi.mock("@/server/db", () => ({ getDb: () => fake.db }));

const bearer = (token: string) => `Bearer ${token}`;

beforeEach(() => fake.reset());

describe("assistant keys", () => {
  it("name their owner and are not stored readable", async () => {
    const { token } = await createToken("owner");

    expect(await findTokenOwner(bearer(token))).toBe("owner");
    expect(JSON.stringify(fake.rows("assistantToken"))).not.toContain(token);
  });

  it("are denied when missing, unknown, replaced, revoked or expired", async () => {
    const { token: first } = await createToken("owner");
    const { token: second } = await createToken("owner");
    expect(await findTokenOwner(null)).toBeUndefined();
    expect(await findTokenOwner(bearer("unknown"))).toBeUndefined();
    expect(await findTokenOwner(bearer(first))).toBeUndefined();

    fake.rows("assistantToken")[0]!.expiresAt = new Date(0);
    expect(await findTokenOwner(bearer(second))).toBeUndefined();

    const { token: third } = await createToken("owner");
    await revokeToken("owner");
    expect(await findTokenOwner(bearer(third))).toBeUndefined();
  });
});

describe("the assistant's daily limit", () => {
  const spent = (byAssistant: boolean, key: string) =>
    fake.insert("creditEntry", {
      ownerId: "owner",
      key,
      amount: -1,
      byAssistant,
    });

  it("counts only what the assistant spent", async () => {
    const db = fake.db as Db;
    spent(false, "site");
    expect(await assistantRefusal(db, "owner", 1)).toBeUndefined();

    spent(true, "assistant");

    expect(await assistantRefusal(db, "owner", 1)).toBe("daily_limit");
  });
});
