import { describe, expect, it } from "vitest";
import { withKind } from "./home-kind";
import { needsSchema, type Needs } from "./schema";

const needs: Needs = {
  budget: { maxMonthly: 2500, currency: "PEN", priority: "must" },
  districts: { slugs: ["lince"], priority: "must" },
  bedrooms: { min: 2, priority: "must" },
};

describe("withKind", () => {
  it("asks for a room without the bedrooms of a whole home", () => {
    const { bedrooms, ...others } = needs;

    expect(bedrooms).toBeDefined();
    expect(withKind(needs, "room")).toEqual({ ...others, homeKind: "room" });
  });

  it("keeps the bedrooms when either will do", () => {
    expect(withKind(needs, "either")).toEqual({ ...needs, homeKind: "either" });
  });

  it("never stores a whole home", () => {
    const whole = withKind({ ...needs, homeKind: "either" }, "whole_home");

    expect(JSON.stringify(needsSchema.parse(whole))).toBe(
      JSON.stringify(needs),
    );
  });
});
