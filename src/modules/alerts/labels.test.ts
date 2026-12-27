import { expect, it } from "vitest";
import { alertsLinkText } from "./labels";

it("names the date of the latest alert, not its count", () => {
  const createdAt = new Date("2026-12-26T15:00:00Z");

  expect(alertsLinkText({ createdAt, homes: 2 })).toBe(
    "Última alerta: 26 dic. 2026",
  );
});

it("names what alerts bring while there is none", () => {
  expect(alertsLinkText(undefined)).toBe("Avisos nuevos");
});
