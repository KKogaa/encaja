import { describe, expect, it } from "vitest";
import { needsSchema } from "./schema";

const required = {
  budget: { maxMonthly: 2500, currency: "PEN", priority: "must" },
  districts: { slugs: ["miraflores"], priority: "must" },
};

describe("needsSchema", () => {
  it("leaves unstated needs absent", () => {
    expect(needsSchema.parse(required)).toEqual(required);
  });

  it.each(["room", "either"])("accepts a search for %s", (homeKind) => {
    const needs = { ...required, homeKind };

    expect(needsSchema.parse(needs)).toEqual(needs);
  });

  it.each([
    ["no budget", { districts: required.districts }],
    [
      "no district",
      { ...required, districts: { slugs: [], priority: "must" } },
    ],
    ["a need without priority", { ...required, balcony: {} }],
    ["a stored whole home", { ...required, homeKind: "whole_home" }],
    ["an unknown need", { ...required, pool: { priority: "nice" } }],
  ])("rejects %s", (_, value) => {
    expect(needsSchema.safeParse(value).success).toBe(false);
  });
});
