import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BuyPack } from "./buy-pack";
import {
  OwnPurchases,
  UnfinishedPurchase,
  RefundInProcess,
} from "./own-purchases";
import { PurchaseDetails } from "./purchase-details";
import type { Packs, Purchase } from "./schema";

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
const packs: Packs = [
  { credits: 10, priceInCentimos: 1250 },
  { credits: 25, priceInCentimos: 3000 },
  { credits: 100, priceInCentimos: 9000 },
];
const receipt = "Constancia de compra. No es boleta ni factura.";

function link(name: string) {
  return screen.getByRole("link", { name }).getAttribute("href");
}

describe("BuyPack", () => {
  it("shows the full price before paying, and sends what it showed", async () => {
    const buy = vi.fn().mockResolvedValue("price_changed");
    render(<BuyPack packs={[purchase]} buy={buy} />);
    expect(screen.getByText("10 créditos")).toBeTruthy();
    expect(screen.getByText("S/ 12.50")).toBeTruthy();
    expect(screen.getByText(/^Precio total, con IGV\./)).toBeTruthy();
    expect(screen.queryByText(/por crédito/)).toBeNull();
    expect(screen.queryByRole("radio")).toBeNull();
    expect(link("términos")).toBe("/terminos");

    fireEvent.click(screen.getByRole("button", { name: "Pagar S/ 12.50" }));

    const problem = await screen.findByRole("alert");
    expect(problem.textContent).toBe("El precio cambió. Actualiza la página.");
    expect(document.activeElement).toBe(problem);
    expect(Object.fromEntries(buy.mock.calls[0]![1])).toEqual({
      pack: "10:1250",
    });
  });

  it("can't be changed or sent again while the payment opens", async () => {
    let finish = () => {};
    const buy = vi.fn(
      () => new Promise<undefined>((done) => (finish = () => done(undefined))),
    );
    render(<BuyPack packs={packs} buy={buy} />);

    fireEvent.click(screen.getByRole("button"));

    const button = await screen.findByRole<HTMLButtonElement>("button", {
      name: "Abriendo…",
    });
    expect(button.disabled).toBe(true);
    const choices = screen.getAllByRole<HTMLInputElement>("radio");
    expect(choices.map(({ disabled }) => disabled)).toEqual([true, true, true]);
    await act(async () => finish());
  });

  it("offers each pack with its price, the smallest one chosen", () => {
    render(<BuyPack packs={packs} buy={vi.fn()} />);

    const choices = screen.getAllByRole<HTMLInputElement>("radio");
    expect(choices.map(({ labels }) => labels![0]!.textContent)).toEqual([
      "10 créditos S/ 1.25 por crédito S/ 12.50",
      "25 créditos S/ 1.20 por crédito S/ 30.00",
      "100 créditos S/ 0.90 por crédito S/ 90.00",
    ]);
    expect(choices.map(({ checked }) => checked)).toEqual([true, false, false]);
    expect(screen.getAllByText(/Precio total, con IGV/)).toHaveLength(1);
    expect(screen.getAllByRole("button")).toHaveLength(1);
    fireEvent.click(choices[2]!);
    expect(screen.getByRole("button").textContent).toBe("Pagar S/ 90.00");
  });

  it.each<[string, (radio: HTMLInputElement) => void]>([
    ["", (radio) => fireEvent.click(radio)],
    [" before the page loaded", (radio) => (radio.checked = true)],
  ])("keeps the pack chosen%s if the payment fails", async (_when, choose) => {
    const buy = vi.fn().mockResolvedValue("not_started");
    render(<BuyPack packs={packs} buy={buy} />);
    const larger = screen.getByRole<HTMLInputElement>("radio", { name: /^25/ });
    const pay = screen.getByRole("button");
    choose(larger);

    fireEvent.click(pay);
    await screen.findByRole("alert");
    expect(larger.checked).toBe(true);

    fireEvent.click(pay);
    await vi.waitFor(() => expect(buy).toHaveBeenCalledTimes(2));
    expect(buy.mock.calls.map(([, form]) => form.get("pack"))).toEqual([
      "25:3000",
      "25:3000",
    ]);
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
