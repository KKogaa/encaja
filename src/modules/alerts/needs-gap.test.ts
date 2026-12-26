import { describe, expect, it } from "vitest";
import type { Needs } from "@/modules/needs/schema";
import { needsGap } from "./needs-gap";

function needs(priority: "must" | "nice"): Needs {
  return {
    budget: { maxMonthly: 1500, currency: "PEN", priority },
    districts: { slugs: ["lince"], priority: "nice" },
    homeKind: "room",
  };
}

describe("needsGap", () => {
  it("does not count what is rented as a must-have", () => {
    expect(needsGap(needs("nice"))).toMatch(/obligatorio/);
    expect(needsGap(needs("must"))).toBeUndefined();
  });
});
