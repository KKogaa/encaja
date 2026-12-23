import { describe, expect, it } from "vitest";
import { cases } from "./cases";
import { listings } from "./listings";

const ids = new Set(listings.map(({ id }) => id));
const ranked = cases.filter(({ best }) => best !== null);

describe("the test set", () => {
  it("uses only listings that exist", () => {
    const unknown = cases
      .flatMap((testCase) => testCase.listings)
      .filter((id) => !ids.has(id));

    expect(unknown).toEqual([]);
  });

  it("expects a best home that the case lists and that fits", () => {
    const wrong = ranked.filter(
      ({ best, listings, breaks }) =>
        !listings.includes(best!) || breaks.includes(best!),
    );

    expect(wrong.map(({ id }) => id)).toEqual([]);
  });

  it("gives the top 3 a way to miss: at least 4 homes fit", () => {
    const tooEasy = ranked.filter(
      ({ listings, breaks }) =>
        listings.filter((id) => !breaks.includes(id)).length < 4,
    );

    expect(tooEasy.map(({ id }) => id)).toEqual([]);
  });
});
