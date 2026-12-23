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
    "987654300",
    "987654350",
    "950 100 200",
    "987/654/321",
    "987  654  321",
    "987–654–321",
    "987 - 654 - 321",
    "950 100-200",
    "987-650-300",
    "950-100-200",
    "01 250-1500",
  ])("removes the phone number %s", (phone) => {
    expect(redactContacts(`Llámame al ${phone} hoy`)).toBe(
      "Llámame al [teléfono] hoy",
    );
  });

  it.each([
    ["S/ 2,500 987 654 321", "S/ 2,500 [teléfono]"],
    ["2500\n987 654 321\n90 m2", "2500\n[teléfono]\n90 m2"],
    ["Telf. 987 654\n321", "Telf. [teléfono]"],
  ])("removes only the phone number in %j", (text, redacted) => {
    expect(redactContacts(text)).toBe(redacted);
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
    "2.400 - 2.600",
    "entre 2000 - 2500 2 cuartos",
    "2500 – 3000",
    "900 - 1200",
    "800-1500 soles",
    "de 500 - 900",
    "máximo 2500. 100 m2",
    "alquiler 2500\n350 mantenimiento",
    "Lima 15074\n2500 soles",
    "S/ 2500 350 de mantenimiento",
    "S/ 12500.00",
  ])("keeps the amounts in %s", (text) => {
    expect(redactContacts(text)).toBe(text);
  });
});
