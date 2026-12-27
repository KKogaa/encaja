import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DistrictPicker } from "./district-picker";

const districts = [
  { slug: "ate", name: "Ate" },
  { slug: "brena", name: "Breña" },
  { slug: "lince", name: "Lince" },
  { slug: "santiago-de-surco", name: "Santiago de Surco" },
];

function open(selected: string[] = [], error?: string) {
  const view = render(
    <DistrictPicker
      state={{ status: "ready", districts }}
      selected={selected}
      error={error}
    />,
  );
  const field = screen.getByRole("combobox", { name: "Agregar distrito" });
  const submitted = () =>
    [...view.container.querySelectorAll<HTMLInputElement>("[name=districts]")]
      .map(({ value }) => value)
      .sort();
  return { field, submitted };
}

const type = (field: Element, value: string) =>
  fireEvent.change(field, { target: { value } });
const press = (field: Element, key: string) =>
  fireEvent.keyDown(field, { key });
const offered = () =>
  screen.queryAllByRole("option").map((option) => option.textContent);
const button = (name: string) => screen.getByRole("button", { name });

describe("DistrictPicker", () => {
  it("adds a district matched without accents and stops offering it", () => {
    const { field, submitted } = open();
    type(field, "brena");
    fireEvent.click(screen.getByRole("option", { name: "Breña" }));

    expect(button("Quitar Breña")).toBeDefined();
    expect(submitted()).toEqual(["brena"]);
    expect(field).toHaveProperty("value", "");
    expect(offered()).toEqual([]);
    type(field, "bre");
    expect(offered()).toEqual([]);
  });

  it("is used with the arrows, Enter and Escape", () => {
    const { field, submitted } = open();
    press(field, "ArrowDown");
    press(field, "ArrowDown");

    expect(field.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("option", { selected: true }).id).toBe(
      field.getAttribute("aria-activedescendant"),
    );
    press(field, "Enter");
    expect(submitted()).toEqual(["brena"]);

    type(field, "lin");
    press(field, "Escape");
    expect(field.getAttribute("aria-expanded")).toBe("false");
    expect(field).toHaveProperty("value", "");
  });

  it("closes the list when the field is left", () => {
    const { field } = open();
    type(field, "lin");
    fireEvent.blur(field);

    expect(offered()).toEqual([]);
  });

  it("says when no district matches", () => {
    const { field } = open();
    type(field, "xyz");

    expect(
      screen.getByText("Ningún distrito coincide con «xyz»."),
    ).toBeDefined();
  });

  it("moves focus to the next chip after removing, then to the field", () => {
    const { field, submitted } = open(["ate", "lince"]);
    fireEvent.click(button("Quitar Ate"));
    expect(document.activeElement).toBe(button("Quitar Lince"));
    expect(submitted()).toEqual(["lince"]);

    fireEvent.click(button("Quitar Lince"));
    expect(document.activeElement).toBe(field);
    expect(submitted()).toEqual([]);
  });

  it.each(["loading", "error"] as const)(
    "keeps the missing district message while the list is %s",
    (status) => {
      render(
        <DistrictPicker
          state={{ status }}
          selected={[]}
          error="Falta el distrito."
        />,
      );

      expect(screen.getByText("Falta el distrito.")).toBeDefined();
    },
  );

  it("marks the field when the district is missing", () => {
    const { field } = open([], "Falta el distrito.");

    expect(field.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText("Falta el distrito.")).toBeDefined();
  });
});
