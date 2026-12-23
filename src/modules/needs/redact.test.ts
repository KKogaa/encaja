import { describe, expect, it } from "vitest";
import { redactContacts } from "./redact";

describe("redactContacts", () => {
  it.each([
    "987654321",
    "987 654 321",
    "987-654-321",
    "+51 987654321",
    "(01) 234-5678",
    "01.234.5678",
  ])("removes the phone number %s", (phone) => {
    expect(redactContacts(`Llámame al ${phone} hoy`)).toBe(
      "Llámame al [teléfono] hoy",
    );
  });

  it("removes emails", () => {
    expect(redactContacts("Escribe a ana.p+1@correo.com.pe ya")).toBe(
      "Escribe a [correo] ya",
    );
  });

  it.each([
    "2 cuartos en Lince, máximo 2500",
    "entre 2500 - 3000 soles",
    "hasta 2350-2800, 90 m2",
    "US$ 1,200 y 3 cuartos",
  ])("keeps the amounts in %s", (text) => {
    expect(redactContacts(text)).toBe(text);
  });
});
