// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeDb } from "../../../tests/fake-db";
import { getOwnNeeds } from "./data";

const fake = fakeDb();
vi.mock("@/server/db", () => ({ getDb: () => fake.db }));
vi.mock("@/modules/places/data", () => ({
  placeById: (id: string) =>
    id === "parque-inventado" ? { id, name: "Parque Renombrado" } : undefined,
}));

function needsNear(place: string) {
  return {
    budget: { maxMonthly: 2500, currency: "PEN", priority: "must" },
    near: { place, name: "Parque Viejo", maxMeters: 600, priority: "must" },
  };
}

describe("getOwnNeeds near a place", () => {
  beforeEach(() => fake.reset());

  it("takes the name from the places file", async () => {
    const needs = needsNear("parque-inventado");
    fake.insert("search", { ownerId: "renter", needs });

    expect(await getOwnNeeds("renter")).toEqual({
      status: "saved",
      needs: { ...needs, near: { ...needs.near, name: "Parque Renombrado" } },
    });
  });

  it("can't be read when the place is gone, instead of searching wider", async () => {
    fake.insert("search", { ownerId: "renter", needs: needsNear("retirado") });

    expect(await getOwnNeeds("renter")).toEqual({ status: "unreadable" });
  });
});
