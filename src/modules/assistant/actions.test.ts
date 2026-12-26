// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeDb } from "../../../tests/fake-db";
import {
  allowAssistantAction,
  disconnectAssistantAction,
  setDailyLimitAction,
} from "./actions";

const fake = fakeDb();
const mocks = vi.hoisted(() => ({
  enabled: true,
  user: vi.fn<() => Promise<{ id: string }>>(),
  revalidatePath: vi.fn(),
}));

vi.mock("@/server/db", () => ({ getDb: () => fake.db }));
vi.mock("@/server/auth", () => ({ requireUser: () => mocks.user() }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("not found");
  },
}));
vi.mock("./config", () => ({
  assistantConfig: () => ({ enabled: mocks.enabled }),
}));

beforeEach(() => {
  fake.reset();
  mocks.enabled = true;
  mocks.user.mockReset().mockResolvedValue({ id: "owner" });
  mocks.revalidatePath.mockReset();
});

describe("assistant actions", () => {
  it("disconnects only the owner's assistant and returns 404 for another's", async () => {
    const own = fake.insert("connectedAssistant", {
      ownerId: "owner",
      clientId: "https://claude.ai/client.json",
      disconnectedAt: null,
      lastUsedAt: new Date(),
    });
    const other = fake.insert("connectedAssistant", {
      ownerId: "other",
      clientId: "https://chatgpt.com/client.json",
      disconnectedAt: null,
      lastUsedAt: new Date(),
    });

    await expect(disconnectAssistantAction(other.id)).rejects.toThrow(
      "not found",
    );
    expect(
      fake.rows("connectedAssistant").find((r) => r.id === other.id)
        ?.disconnectedAt,
    ).toBeNull();

    await disconnectAssistantAction(own.id);
    expect(
      fake.rows("connectedAssistant").find((r) => r.id === own.id)
        ?.disconnectedAt,
    ).toBeInstanceOf(Date);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/cuenta");
  });

  it("allows only the owner's assistant while access is on", async () => {
    const own = fake.insert("connectedAssistant", {
      ownerId: "owner",
      clientId: "https://claude.ai/client.json",
      disconnectedAt: new Date(),
      lastUsedAt: new Date(),
    });
    const other = fake.insert("connectedAssistant", {
      ownerId: "other",
      clientId: "https://chatgpt.com/client.json",
      disconnectedAt: new Date(),
      lastUsedAt: new Date(),
    });

    mocks.enabled = false;
    await expect(allowAssistantAction(own.id)).rejects.toThrow("not found");

    mocks.enabled = true;
    await expect(allowAssistantAction(other.id)).rejects.toThrow("not found");

    await allowAssistantAction(own.id);
    expect(
      fake.rows("connectedAssistant").find((r) => r.id === own.id)
        ?.disconnectedAt,
    ).toBeNull();
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/cuenta");
  });

  it("saves the daily limit for the signed-in owner and rejects signed-out calls", async () => {
    await setDailyLimitAction(3);
    expect(fake.rows("assistantLimit")).toMatchObject([
      { ownerId: "owner", dailyCredits: 3 },
    ]);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/cuenta");

    mocks.user.mockRejectedValue(new Error("Authentication required"));
    await expect(disconnectAssistantAction("a1")).rejects.toThrow(
      "Authentication",
    );
    await expect(allowAssistantAction("a1")).rejects.toThrow("Authentication");
    await expect(setDailyLimitAction(1)).rejects.toThrow("Authentication");
  });
});
