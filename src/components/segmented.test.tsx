import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { Segmented } from "./segmented";

const options = [
  { value: "rent", label: "Alquilar" },
  { value: "buy", label: "Comprar" },
];

test("offers one choice as radios in a named group", () => {
  const onChange = vi.fn();
  render(
    <Segmented
      legend="Operación"
      name="operation"
      options={options}
      defaultValue="rent"
      onChange={onChange}
    />,
  );

  expect(screen.getByRole("group", { name: "Operación" })).toBeDefined();
  expect(screen.getByRole("radio", { name: "Alquilar" })).toHaveProperty(
    "checked",
    true,
  );

  fireEvent.click(screen.getByRole("radio", { name: "Comprar" }));

  expect(onChange).toHaveBeenCalledWith("buy");
});

test("can't be changed while disabled", () => {
  render(
    <Segmented
      legend="Operación"
      name="operation"
      options={options}
      value="buy"
      disabled
    />,
  );

  expect(screen.getByRole("group").matches(":disabled")).toBe(true);
});
