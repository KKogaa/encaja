import { describe, expect, it } from "vitest";
import { separateLinks } from "./links";

describe("separateLinks", () => {
  it.each([
    [
      "Depa en Lince https://portal.example/aviso/12.",
      "https://portal.example/aviso/12",
    ],
    [
      "(www.portal.example/aviso?id=3) Depa",
      "https://www.portal.example/aviso?id=3",
    ],
    [
      "Depa portal-ejemplo.com.pe/aviso-7",
      "https://portal-ejemplo.com.pe/aviso-7",
    ],
  ])("takes the source link out of %j", (pasted, url) => {
    const separated = separateLinks(pasted);

    expect(separated).toMatchObject({ url, linkOnly: false });
    expect(separated.text).not.toContain("aviso");
  });

  it.each([
    "Depa https://wa.me/51987654321",
    "Depa https://maps.google.com/maps?q=1 https://maps.app.goo.gl/x",
    "Depa https://portal.example/aviso?phone=987654321",
    "Depa S/ 2.500 en Lince, 2 dorm./1 baño",
    "Escribe a ana@correo.com/ventas",
  ])("finds no source link in %j", (pasted) => {
    expect(separateLinks(pasted).url).toBeNull();
  });

  it("skips a chat link to reach the listing's link", () => {
    expect(
      separateLinks("wa.me/51987654321 Depa https://portal.example/a").url,
    ).toBe("https://portal.example/a");
  });

  it.each(["https://portal.example/aviso/12", " www.portal.example/a \n"])(
    "tells that %j is only a link",
    (pasted) => {
      expect(separateLinks(pasted).linkOnly).toBe(true);
    },
  );
});
