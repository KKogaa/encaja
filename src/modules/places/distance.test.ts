import { describe, expect, it } from "vitest";
import { distanceTo } from "./distance";
import type { Point, Shape } from "./schema";

const square = (low: number, high: number): Point[] => [
  [low, low],
  [low, high],
  [high, high],
  [high, low],
  [low, low],
];

const street: Shape = {
  type: "lines",
  points: [
    [
      [0, 0],
      [0, 0.01],
      [0, 0.02],
    ],
  ],
};

describe("distanceTo", () => {
  it("measures to a point", () => {
    const point: Shape = { type: "point", points: [[[0, 0]]] };
    expect(distanceTo(point, [0.01, 0])).toBeCloseTo(1112, 0);
    expect(distanceTo(point, [0, 0])).toBe(0);
  });

  it("shortens a degree of longitude away from the equator", () => {
    const point: Shape = { type: "point", points: [[[60, 0]]] };
    expect(distanceTo(point, [60, 0.01])).toBeCloseTo(556, 0);
  });

  it("measures to the middle of a street, not to its corners", () => {
    expect(distanceTo(street, [0.001, 0.005])).toBeCloseTo(111, 0);
  });

  it("measures to the end of a street when the home is beyond it", () => {
    expect(distanceTo(street, [0, 0.03])).toBeCloseTo(1112, 0);
  });

  it("takes the nearest of several stretches", () => {
    const stretches: Shape = {
      type: "lines",
      points: [
        ...street.points,
        [
          [0.05, 0],
          [0.05, 0.02],
        ],
      ],
    };
    expect(distanceTo(stretches, [0.049, 0.01])).toBeCloseTo(111, 0);
  });

  it("is zero inside an area and measures to the edge outside", () => {
    const campus: Shape = { type: "areas", points: [square(0, 0.02)] };
    expect(distanceTo(campus, [0.01, 0.01])).toBe(0);
    expect(distanceTo(campus, [0.01, 0.03])).toBeCloseTo(1112, 0);
  });

  it("measures to the edge from a hole in an area", () => {
    const ring: Shape = {
      type: "areas",
      points: [square(0, 0.03).toReversed(), square(0.01, 0.02)],
    };
    expect(distanceTo(ring, [0.015, 0.015])).toBeCloseTo(556, 0);
    expect(distanceTo(ring, [0.005, 0.005])).toBe(0);
  });

  it("is zero where two areas of a place overlap", () => {
    const twice: Shape = {
      type: "areas",
      points: [square(0, 0.02), square(0, 0.02)],
    };
    expect(distanceTo(twice, [0.01, 0.01])).toBe(0);
  });
});
