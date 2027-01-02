import { describe, expect, it } from "vitest";
import { linkLines } from "./shortlist-text";

const url = "https://uno.example/1";

describe("the links an assistant gets", () => {
  it("keeps one line for one advert and none for a hidden link", () => {
    expect(linkLines({ url }, "alquiler")).toEqual([`Aviso original: ${url}`]);
    expect(linkLines({ url: null }, "alquiler")).toEqual([]);
  });

  it("gives one line per advert, with the amount when it differs", () => {
    const adverts = [
      { site: "uno.example", url },
      {
        site: "dos.example",
        url: "https://dos.example/2",
        price: { amount: 680, currency: "USD" as const },
      },
    ];

    expect(linkLines({ url, adverts }, "precio")).toEqual([
      `Aviso en uno.example: ${url}`,
      "Aviso en dos.example: https://dos.example/2 (precio US$ 680)",
    ]);
  });
});
