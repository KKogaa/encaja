import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CheckRow, Field, Input } from "./field";

describe("field", () => {
  it("names its input with the label above it", () => {
    render(
      <Field id="rent" label="Alquiler al mes">
        <Input id="rent" />
      </Field>,
    );
    expect(screen.getByLabelText("Alquiler al mes")).toBeInstanceOf(
      HTMLInputElement,
    );
  });

  it("ticks a box from anywhere on its row", () => {
    render(<CheckRow>Lince · S/ 2,200</CheckRow>);
    screen.getByText("Lince · S/ 2,200").click();
    expect(screen.getByRole<HTMLInputElement>("checkbox").checked).toBe(true);
  });
});
