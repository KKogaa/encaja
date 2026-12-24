import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BuyPack } from "./buy-pack";
import {
  OwnPurchases,
  UnfinishedPurchase,
  RefundInProcess,
} from "./own-purchases";
import { PurchaseDetails } from "./purchase-details";
import type { Purchase } from "./schema";

const purchase: Purchase = {
  id: "compra1",
  credits: 10,
  priceInCentimos: 1250,
  status: "pending",
  createdAt: new Date("2027-01-05T15:00:00Z"),
  paidAt: null,
};
const paid: Purchase = {
  ...purchase,
  status: "paid",
  paidAt: new Date("2027-01-06T15:00:00Z"),
};
const receipt = "Constancia de compra. No es boleta ni factura.";

function link(name: string) {
  return screen.getByRole("link", { name }).getAttribute("href");
}

describe("BuyPack", () => {
  it("shows the full price before paying, and sends what it showed", async () => {
    const buy = vi.fn().mockResolvedValue("price_changed");
    render(<BuyPack pack={purchase} buy={buy} />);
    expect(screen.getByText("10 créditos")).toBeTruthy();
    expect(screen.getByText("S/ 12.50")).toBeTruthy();
    expect(screen.getByText("Precio total, con IGV")).toBeTruthy();
    expect(link("términos")).toBe("/terminos");

    fireEvent.click(
      screen.getByRole("button", { name: "Pagar con Yape o tarjeta" }),
    );

    expect((await screen.findByRole("alert")).textContent).toBe(
      "El precio cambió. Actualiza la página.",
    );
    expect(Object.fromEntries(buy.mock.calls[0]![1])).toEqual({
      credits: "10",
      priceInCentimos: "1250",
    });
  });
});

describe("PurchaseDetails", () => {
  it("says that a pending payment added nothing yet", () => {
    render(<PurchaseDetails purchase={purchase} />);

    expect(screen.getByRole("heading").textContent).toBe("Pago pendiente");
    expect(screen.getByRole("status").textContent).toMatch(
      /^Aún no agregamos créditos/,
    );
    expect(link("Actualizar")).toBe("/compras/compra1");
    expect(link("Compra de nuevo")).toBe("/creditos");
    expect(screen.queryByText(receipt)).toBeNull();
  });

  it("says that a failed payment added nothing, with a way to retry", () => {
    render(<PurchaseDetails purchase={{ ...purchase, status: "failed" }} />);

    expect(screen.getByRole("heading").textContent).toBe(
      "El pago no se completó",
    );
    expect(screen.getByRole("alert").textContent).toBe(
      "No agregamos créditos.",
    );
    expect(link("Intentar de nuevo")).toBe("/creditos");
    expect(screen.queryByText(receipt)).toBeNull();
  });

  it("is the receipt of a completed purchase", () => {
    render(<PurchaseDetails purchase={paid} />);

    expect(screen.getByRole("heading").textContent).toBe("Compra completada");
    const values = screen
      .getAllByRole("definition")
      .map(({ textContent }) => textContent);
    expect(values).toEqual(["10", "S/ 12.50", "6 ene. 2027", "compra1"]);
    expect(screen.getByText(receipt)).toBeTruthy();
  });
});

describe("a refunded purchase", () => {
  it.each([
    [
      "refund_pending",
      "Devolución en curso",
      /no puedes usar los créditos/,
      "status",
    ],
    ["refund_completed", "Compra devuelta", /retiramos los créditos/, null],
    [
      "refund_failed",
      "La devolución falló",
      /Tus créditos no cambiaron/,
      "alert",
    ],
  ] as const)("says that it is %s", (status, title, text, role) => {
    render(<PurchaseDetails purchase={{ ...paid, status }} />);

    expect(screen.getByRole("heading").textContent).toBe(title);
    expect(screen.getByText(text).getAttribute("role")).toBe(role);
    expect(screen.getByText(receipt)).toBeTruthy();
  });
});

describe("the balance during a refund", () => {
  const note = /Tu saldo no incluye/;

  it("says that it leaves out the credits being refunded", () => {
    render(
      <RefundInProcess purchases={[{ ...paid, status: "refund_pending" }]} />,
    );
    expect(screen.getByText(note)).toBeTruthy();
  });

  it("says nothing without a refund in process", () => {
    render(<RefundInProcess purchases={[paid]} />);
    expect(screen.queryByText(note)).toBeNull();
  });
});

describe("the renter's purchases", () => {
  it("links to each one", () => {
    render(<OwnPurchases purchases={[paid]} />);
    expect(link("10 créditos, 5 ene. 2027")).toBe("/compras/compra1");
    expect(screen.getByText("Pagada")).toBeTruthy();
  });

  it("points to the latest one only while it is unfinished", () => {
    const { rerender } = render(<UnfinishedPurchase latest={purchase} />);
    expect(screen.getByRole("status").textContent).toContain("Pago pendiente");

    rerender(<UnfinishedPurchase latest={paid} />);
    expect(screen.queryByRole("status")).toBeNull();
  });
});
