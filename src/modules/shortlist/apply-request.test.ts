import { describe, expect, it } from "vitest";
import type { Needs, PurchaseNeeds } from "@/modules/needs/schema";
import type {
  AdjustRequest,
  NeedChange,
  PurchaseAdjustRequest,
  PurchaseNeedChange,
} from "./adjust-request";
import { applyPurchaseRequest, applyRequest } from "./apply-request";

const needs: Needs = {
  budget: { maxMonthly: 3000, currency: "PEN", priority: "must" },
  districts: { slugs: ["lince"], priority: "must" },
  areaM2: { min: 70, priority: "must" },
  bedrooms: { min: 1, priority: "nice" },
  balcony: { priority: "nice" },
};
const districts = [
  { slug: "lince", name: "Lince" },
  { slug: "miraflores", name: "Miraflores" },
];

function change(part: Partial<NeedChange> & Pick<NeedChange, "need">) {
  return {
    action: "set",
    value: null,
    currency: null,
    priority: null,
    districts: [],
    ...part,
  } satisfies NeedChange;
}

function apply(request: Partial<AdjustRequest>, from = needs) {
  return applyRequest(
    from,
    { homeKind: null, changes: [], near: [], other: [], ...request },
    districts,
    0.1,
  );
}

describe("applyRequest", () => {
  it("moves a need by a tenth when no number is given, keeping its priority", () => {
    const { needs: next, notes } = apply({
      changes: [
        change({ need: "areaM2", action: "lower" }),
        change({ need: "budget", action: "lower" }),
      ],
    });

    expect(next).toEqual({
      ...needs,
      areaM2: { min: 63, priority: "must" },
      budget: { maxMonthly: 2700, currency: "PEN", priority: "must" },
    });
    expect(notes).toEqual([]);
  });

  it("takes stated numbers, currencies and priorities", () => {
    const { needs: next } = apply({
      changes: [
        change({ need: "budget", value: 800, currency: "USD" }),
        change({ need: "areaM2", priority: "nice" }),
        change({ need: "bedrooms", action: "higher" }),
      ],
    });

    expect(next.budget).toEqual({
      maxMonthly: 800,
      currency: "USD",
      priority: "must",
    });
    expect(next.areaM2).toEqual({ min: 70, priority: "nice" });
    expect(next.bedrooms).toEqual({ min: 2, priority: "nice" });
  });

  it("treats a number with more or less as the size of the step", () => {
    const { needs: next } = apply({
      changes: [
        change({ need: "budget", action: "lower", value: 200 }),
        change({ need: "areaM2", action: "lower", value: 10 }),
        change({ need: "bedrooms", action: "higher", value: 1 }),
      ],
    });

    expect(next.budget.maxMonthly).toBe(2800);
    expect(next.areaM2?.min).toBe(60);
    expect(next.bedrooms?.min).toBe(2);
  });

  it("does not move the budget when only its priority changes", () => {
    const from: Needs = {
      ...needs,
      budget: { maxMonthly: 2555, currency: "PEN", priority: "must" },
    };

    const { needs: next } = apply(
      { changes: [change({ need: "budget", priority: "nice" })] },
      from,
    );

    expect(next.budget.maxMonthly).toBe(2555);
  });

  it.each([
    [
      change({ need: "budget", action: "lower", value: 100, currency: "USD" }),
      "en la moneda de tu presupuesto",
    ],
    [change({ need: "budget", action: "lower", value: 3000 }), "no queda"],
    [change({ need: "areaM2", action: "lower", value: 70 }), "no queda"],
  ])("does not apply a step it cannot take", (asked, reason) => {
    const { needs: next, notes } = apply({ changes: [asked] });

    expect(next).toEqual(needs);
    expect(notes.join()).toContain(reason);
  });

  it("adds and removes features and districts", () => {
    const { needs: next, notes } = apply({
      changes: [
        change({ need: "balcony", action: "remove" }),
        change({ need: "parking", action: "add" }),
        change({
          need: "districts",
          action: "add",
          districts: ["Miraflores", "Chosica"],
        }),
      ],
    });

    expect(next.balcony).toBeUndefined();
    expect(next.parking).toEqual({ priority: "must" });
    expect(next.districts?.slugs).toEqual(["lince", "miraflores"]);
    expect(notes).toEqual(["Aún no cubrimos Chosica."]);
  });

  it("adds and drops an appliance without touching the other needs", () => {
    const added = apply({
      changes: [change({ need: "washingMachine", action: "add" })],
    }).needs;
    expect(added).toEqual({ ...needs, washingMachine: { priority: "must" } });

    const dropped = apply(
      { changes: [change({ need: "washingMachine", action: "remove" })] },
      { ...added, fridge: { priority: "nice" } },
    ).needs;
    expect(dropped).toEqual({ ...needs, fridge: { priority: "nice" } });
  });

  it.each([
    [change({ need: "budget", action: "remove" }), "presupuesto es necesario"],
    [change({ need: "bedrooms", action: "lower" }), "menos de un dormitorio"],
    [
      change({ need: "districts", action: "remove", districts: ["Lince"] }),
      "al menos un distrito",
    ],
  ])("says why it cannot make a change", (asked, reason) => {
    const { needs: next, notes } = apply({ changes: [asked] });

    expect(next).toEqual(needs);
    expect(notes.join()).toContain(reason);
  });

  it("does not invent a minimum the renter never stated", () => {
    const without = { ...needs, areaM2: undefined };

    const { needs: next, notes } = apply(
      { changes: [change({ need: "areaM2", action: "lower" })] },
      without,
    );

    expect(next).toEqual(without);
    expect(notes).toEqual(["No pediste un área mínima. Dinos cuántos m²."]);
  });

  it("leaves the needs alone when asked for proximity", () => {
    const { needs: next, notes } = apply({
      near: ["el parque Kennedy"],
      other: ["vista al mar"],
    });

    expect(next).toEqual(needs);
    expect(notes).toEqual([
      "No podemos juzgar la cercanía («el parque Kennedy»): de cada aviso solo sabemos el distrito.",
      "No podemos usar: vista al mar.",
    ]);
  });

  it("drops bedrooms and explains it when switching to a room search", () => {
    const withBedrooms: Needs = {
      ...needs,
      bedrooms: { min: 2, priority: "must" },
    };
    const toRoom = apply({ homeKind: "room" }, withBedrooms);
    expect(toRoom.needs.homeKind).toBe("room");
    expect(toRoom.needs.bedrooms).toBeUndefined();
    expect(toRoom.notes).toEqual([
      "Quitamos el mínimo de dormitorios porque buscas una habitación.",
    ]);

    const toWhole = apply({ homeKind: "whole_home" }, toRoom.needs);
    expect(toWhole.needs.homeKind).toBeUndefined();
    expect(toWhole.notes).toEqual([]);

    const toEither = apply({ homeKind: "either" }, withBedrooms);
    expect(toEither.needs.homeKind).toBe("either");
    expect(toEither.needs.bedrooms).toEqual({ min: 2, priority: "must" });
  });
});

describe("applyPurchaseRequest", () => {
  const purchase: PurchaseNeeds = {
    operation: "buy",
    budget: { maxTotal: 150000, currency: "USD", priority: "must" },
    districts: { slugs: ["lince"], priority: "must" },
    areaM2: { min: 70, priority: "must" },
    bedrooms: { min: 2, priority: "nice" },
    balcony: { priority: "nice" },
  };

  function purchaseChange(
    part: Partial<PurchaseNeedChange> & Pick<PurchaseNeedChange, "need">,
  ): PurchaseNeedChange {
    return {
      action: "set",
      value: null,
      currency: null,
      priority: null,
      districts: [],
      ...part,
    };
  }

  function applyPurchase(
    request: Partial<PurchaseAdjustRequest>,
    from = purchase,
  ) {
    return applyPurchaseRequest(
      from,
      {
        operation: null,
        budgetPeriod: null,
        changes: [],
        near: [],
        other: [],
        ...request,
      },
      districts,
      0.1,
    );
  }

  it("raises and lowers the total price by a stated amount", () => {
    const raised = applyPurchase({
      changes: [
        purchaseChange({ need: "budget", action: "higher", value: 10000 }),
      ],
    });
    expect(raised.needs.budget).toEqual({
      maxTotal: 160000,
      currency: "USD",
      priority: "must",
    });
    expect(raised.notes).toEqual([]);

    const lowered = applyPurchase({
      changes: [
        purchaseChange({ need: "budget", action: "lower", value: 20000 }),
      ],
    });
    expect(lowered.needs.budget.maxTotal).toBe(130000);
  });

  it("moves the total price by the step share when no amount is given", () => {
    const { needs: next } = applyPurchase({
      changes: [purchaseChange({ need: "budget", action: "higher" })],
    });

    expect(next.budget.maxTotal).toBe(165000);
  });

  it("keeps the saved currency unless a set names another one", () => {
    const same = applyPurchase({
      changes: [purchaseChange({ need: "budget", value: 160000 })],
    });
    expect(same.needs.budget).toEqual({
      maxTotal: 160000,
      currency: "USD",
      priority: "must",
    });

    const switched = applyPurchase({
      changes: [
        purchaseChange({ need: "budget", value: 500000, currency: "PEN" }),
      ],
    });
    expect(switched.needs.budget).toEqual({
      maxTotal: 500000,
      currency: "PEN",
      priority: "must",
    });
  });

  it.each([
    [
      purchaseChange({
        need: "budget",
        action: "higher",
        value: 10000,
        currency: "PEN",
      }),
      "en la moneda de tu presupuesto",
    ],
    [
      purchaseChange({ need: "budget", action: "lower", value: 150000 }),
      "no queda",
    ],
    [
      purchaseChange({ need: "budget", action: "remove" }),
      "presupuesto es necesario",
    ],
  ])("refuses an invalid purchase budget change", (asked, reason) => {
    const { needs: next, notes } = applyPurchase({ changes: [asked] });

    expect(next).toEqual(purchase);
    expect(notes.join()).toContain(reason);
  });

  it("updates districts, features, minimums and unusable notes", () => {
    const { needs: next, notes } = applyPurchase({
      changes: [
        purchaseChange({ need: "balcony", action: "remove" }),
        purchaseChange({ need: "petsAllowed", action: "add" }),
        purchaseChange({
          need: "districts",
          action: "add",
          districts: ["Miraflores"],
        }),
        purchaseChange({ need: "bedrooms", action: "higher", value: 1 }),
      ],
      near: ["un parque"],
      other: ["amoblado"],
    });

    expect(next.balcony).toBeUndefined();
    expect(next.petsAllowed).toEqual({ priority: "must" });
    expect(next.districts?.slugs).toEqual(["lince", "miraflores"]);
    expect(next.bedrooms?.min).toBe(3);
    expect(notes).toEqual([
      "No podemos juzgar la cercanía («un parque»): de cada aviso solo sabemos el distrito.",
      "No podemos usar: amoblado.",
    ]);
  });
});
