import { describe, expect, it } from "vitest";
import { nothingStated } from "./correct-facts";
import { asRoomFacts, fitsKind } from "./home-kind";

describe("fitsKind", () => {
  it.each([
    ["whole_home", { wholeHome: true, room: false }],
    ["private_room", { wholeHome: false, room: true }],
    ["shared_room", { wholeHome: false, room: true }],
    ["shared_unclear", { wholeHome: false, room: true }],
    [null, { wholeHome: true, room: false }],
  ] as const)("places %s in the searches it belongs to", (kind, expected) => {
    expect({
      wholeHome: fitsKind(undefined, kind),
      room: fitsKind("room", kind),
    }).toEqual(expected);
    expect(fitsKind("either", kind)).toBe(true);
  });
});

describe("asRoomFacts", () => {
  const facts = { ...nothingStated, bedrooms: 3, areaM2: 12 };

  it.each(["private_room", "shared_room", "shared_unclear"] as const)(
    "drops the whole home's bedrooms from a %s",
    (homeKind) => {
      expect(asRoomFacts({ ...facts, homeKind })).toEqual({
        ...facts,
        homeKind,
        bedrooms: null,
      });
    },
  );

  it.each(["whole_home", null] as const)(
    "keeps the bedrooms of a home of kind %s",
    (homeKind) => {
      expect(asRoomFacts({ ...facts, homeKind }).bedrooms).toBe(3);
    },
  );
});
