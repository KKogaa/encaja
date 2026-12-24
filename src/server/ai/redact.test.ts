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
    ["Cel 987 654\n321\n70 m2", "Cel [teléfono]\n70 m2"],
    ["2500\n987\n654\n321\n70 m2", "2500\n[teléfono]\n70 m2"],
    ["Cel +51 987\n654321\n70 m2", "Cel [teléfono]\n70 m2"],
    ["Cel +1 305 555\n1234", "Cel [teléfono]"],
    ["Fijo 01 445\n2233\n70 m2", "Fijo [teléfono]\n70 m2"],
    ["Fijo (01)-302\n3016\n2500", "Fijo [teléfono]\n2500"],
    ["Fijo (01) - 302\n3016", "Fijo [teléfono]"],
    ["S/ 950\n987 654 321", "S/ 950\n[teléfono]"],
    ["S/ 1,950\n987 654 321", "S/ 1,950\n[teléfono]"],
    ["S/ 950 987 654 321", "S/ 950 [teléfono]"],
    ["S/ 5190.00\n(01) 748 3776", "S/ 5190.00\n[teléfono]"],
    ["S/ 1260 - 968 985 166 - 350", "S/ 1260 - [teléfono] - 350"],
    ["Cel 980 912 345 / 987 654 321", "Cel [teléfono] / [teléfono]"],
    ["Fijo 044\n223344\n70 m2", "Fijo [teléfono]\n70 m2"],
    ["Fijo 445\n2233\n70 m2", "Fijo [teléfono]\n70 m2"],
    ["S/. 482 3473", "S/. [teléfono]"],
    ["Informes/ 987 654 321", "Informes/ [teléfono]"],
    ["Llamadas/987-654-321", "Llamadas/[teléfono]"],
    ["Citas/ 445 2233", "Citas/ [teléfono]"],
    ["S/ 987 654 321", "S/ [teléfono]"],
    ["Cel $987654321", "Cel $[teléfono]"],
    ["S/ 995 987 654 321", "S/ 995 [teléfono]"],
    ["S/ 950 (044) 223 344", "S/ 950 [teléfono]"],
    ["S/ 968 985 166 - 350", "S/ [teléfono] - 350"],
    ["S/ 987 954 321 976 543 210", "S/ [teléfono] [teléfono]"],
    ["S/ 968 985 166 445 2233", "S/ [teléfono] [teléfono]"],
    ["S/ 968 985 166\n120 m2", "S/ [teléfono]\n120 m2"],
    ["S/ 995 987 654     321", "S/ [teléfono]     321"],
    ["S/ 995 987 654 321 Metro Lima", "S/ 995 [teléfono] Metro Lima"],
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
    "S/ 800 - 1500",
    "S/ 700\n2500",
    "S/ 900 - 1200\n65 m2",
    "S/ 2.900 - 3.200\n65 m2",
    "S/ 950.00\n350.00",
    "S/ 950\n350\n120 m2",
    "Área 120\n2500 soles",
    "mantenimiento 350\n2500 soles",
  ])("keeps the amounts in %s", (text) => {
    expect(redactContacts(text)).toBe(text);
  });
});
