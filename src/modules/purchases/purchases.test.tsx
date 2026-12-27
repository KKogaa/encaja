import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BuyPack, PackList } from "./buy-pack";
import {
  OwnPurchases,
  UnfinishedPurchase,
  RefundInProcess,
} from "./own-purchases";
import { BeforePaying } from "./before-paying";
import { PurchaseDetails, PurchaseIntro } from "./purchase-details";
import { PurchaseTitle } from "./purchase-updates";
import type { Packs, Purchase, PurchaseStatus, Seller } from "./schema";

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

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
const seller: Seller = {
  name: "Vendedor Inventado S.A.C.",
  ruc: "20000000001",
  address: "Calle Falsa 123",
  email: "ventas@example.com",
};
const receipt = "Constancia de compra. No es boleta ni factura.";

function link(name: string) {
  return screen.getByRole("link", { name }).getAttribute("href");
}

const noChange = async (): Promise<PurchaseStatus> => "pending";

function details(
  shown: Purchase,
  others: Partial<ComponentProps<typeof PurchaseDetails>> = {},
) {
  return (
    <>
      <PurchaseTitle status={shown.status} />
      <PurchaseIntro purchase={shown} balance={others.balance ?? 13} />
      <PurchaseDetails
        purchase={shown}
        balance={13}
        refundable={false}
        seller={seller}
        readStatus={noChange}
        {...others}
      />
    </>
  );
}

describe("PackList", () => {
  it("lists multiple packs with price per credit and no radios", () => {
    render(<PackList packs={packs} />);

    expect(screen.queryAllByRole("radio")).toHaveLength(0);
    expect(screen.getByText("10 créditos")).toBeTruthy();
    expect(screen.getByText("S/ 1.25 por crédito")).toBeTruthy();
    expect(screen.getByText("S/ 12.50")).toBeTruthy();
    expect(screen.getByText("100 créditos")).toBeTruthy();
    expect(screen.getByText("S/ 0.90 por crédito")).toBeTruthy();
    expect(screen.getByText("S/ 90.00")).toBeTruthy();
  });

  it("shows a single pack without price per credit or radio", () => {
    render(<PackList packs={[purchase]} />);

    expect(screen.queryAllByRole("radio")).toHaveLength(0);
    expect(screen.getByText("10 créditos")).toBeTruthy();
    expect(screen.getByText("S/ 12.50")).toBeTruthy();
    expect(screen.queryByText(/por crédito/)).toBeNull();
  });
});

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

describe("BuyPack on Mercado Pago", () => {
  afterEach(() => vi.useRealTimers());

  it("says where the payment happens and how to pay there", () => {
    render(<BuyPack packs={packs} site="Mercado Pago" buy={vi.fn()} />);

    expect(screen.getByRole("button").textContent).toBe(
      "Pagar S/ 12.50 en Mercado Pago",
    );
    expect(
      screen.getByText(
        /^Paga con Yape, o con tarjeta sin crear cuenta en Mercado Pago\./,
      ),
    ).toBeTruthy();
  });

  it("can be used again when the redirect takes 10 seconds, each time", async () => {
    vi.useFakeTimers();
    const answers: (() => void)[] = [];
    const buy = () =>
      new Promise<undefined>((done) => answers.push(() => done(undefined)));
    render(<BuyPack packs={packs} site="Mercado Pago" buy={buy} />);
    const button = screen.getByRole<HTMLButtonElement>("button");

    for (let attempt = 1; attempt <= 2; attempt += 1) {
      await act(async () => void fireEvent.click(button));
      expect(button.textContent).toBe("Abriendo Mercado Pago…");
      expect(button.disabled).toBe(true);
      await act(() => vi.advanceTimersByTimeAsync(9_999));
      expect(screen.queryByRole("alert")).toBeNull();

      await act(() => vi.advanceTimersByTimeAsync(1));
      expect(screen.getByRole("alert").textContent).toBe(
        "No pudimos abrir Mercado Pago. Intenta de nuevo.",
      );
      expect(button.disabled).toBe(false);
    }
    for (const sent of [0, 1]) await act(async () => answers[sent]!());
  });

  it("offers to verify the email when there is none", async () => {
    render(
      <BuyPack
        packs={packs}
        site="Mercado Pago"
        verifyEmail={<button type="button">Verificar mi correo</button>}
        buy={vi.fn().mockResolvedValue("no_email")}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /^Pagar/ }));

    const problem = await screen.findByRole("alert");
    expect(problem.textContent).toBe(
      "Necesitas un correo verificado para comprar. Verificar mi correo",
    );
  });
});

describe("PurchaseDetails", () => {
  it.each<[string, Partial<Purchase>, string | null, string | null]>([
    ["nothing of an unknown site", {}, null, null],
    ["the site alone", { site: "Mercado Pago" }, "Mercado Pago", null],
    [
      "the method it stated",
      { site: "Mercado Pago", method: "yape" },
      "Mercado Pago",
      "Yape",
    ],
  ])("says how it was paid: %s", (_shown, payment, site, method) => {
    const { container } = render(details({ ...paid, ...payment }));

    const fact = (label: string) =>
      [...container.querySelectorAll("dt")].find(
        (term) => term.textContent === label,
      )?.nextElementSibling?.textContent ?? null;
    expect([fact("Pagado en"), fact("Medio de pago")]).toEqual([site, method]);
  });

  it("says that a pending payment added nothing yet and not to pay twice", () => {
    render(details({ ...purchase, returnPath: "/comparar" }));

    expect(screen.getByRole("heading").textContent).toBe("Pago pendiente");
    const sentence = screen.getByText(
      "Aún no agregamos créditos. Si ya pagaste, no pagues otra vez: llegan solos.",
    );
    expect(sentence.closest("[aria-live=polite]")).toBeTruthy();
    expect(screen.getByText("Esta página se actualiza sola.")).toBeTruthy();
    expect(link("Actualizar ahora")).toBe("/compras/compra1");
    expect(link("No pagué: comprar de nuevo")).toBe(
      "/creditos?volver=/comparar",
    );
    expect(screen.queryByText(receipt)).toBeNull();
    expect(screen.queryByText("Vende")).toBeNull();
  });

  it("says that a failed payment added nothing, with a way to retry", () => {
    render(details({ ...purchase, status: "failed", returnPath: "/opciones" }));

    expect(screen.getByRole("heading").textContent).toBe(
      "El pago no se completó",
    );
    expect(screen.getByRole("alert").textContent).toBe(
      "No agregamos créditos.",
    );
    expect(screen.getByText(/escríbenos con el número de compra/)).toBeTruthy();
    expect(link("Intentar de nuevo")).toBe("/creditos?volver=/opciones");
    expect(screen.queryByText(receipt)).toBeNull();
  });

  it("is the receipt of a completed purchase", () => {
    render(details(paid));

    expect(screen.getByRole("heading").textContent).toBe("Compra completada");
    const sentence = screen.getByText(
      "Agregamos 10 créditos. Ahora tienes 13.",
    );
    expect(sentence.closest("[aria-live=polite]")).toBeTruthy();
    const values = screen
      .getAllByRole("definition")
      .map(({ textContent }) => textContent);
    expect(values).toEqual([
      "10",
      "S/ 12.50",
      "6 ene. 2027",
      "Vendedor Inventado S.A.C.RUC\u00a020000000001",
      "compra1",
    ]);
    expect(screen.getByText(receipt)).toBeTruthy();
  });

  it.each([
    [undefined, "Ver mis opciones", "/opciones"],
    ["/opciones", "Volver a mis opciones", "/opciones"],
    ["/comparar", "Volver a la comparación", "/comparar"],
    ["/alertas", "Volver a mis alertas", "/alertas"],
    ["/cuenta", "Volver a mi cuenta", "/cuenta"],
  ] as const)("leads back from %s with '%s'", (returnPath, label, href) => {
    render(details({ ...paid, returnPath }));
    expect(link(label)).toBe(href);
  });

  it.each<PurchaseStatus>([
    "pending",
    "failed",
    "paid",
    "refund_failed",
    "charged_back",
  ])("offers to write about a purchase that is %s", (status) => {
    const { rerender } = render(details({ ...purchase, status }));
    expect(link("Escribir sobre esta compra")).toBe(
      "mailto:ventas@example.com?subject=Compra%20compra1",
    );

    rerender(details({ ...purchase, status }, { seller: undefined }));
    expect(screen.queryByText("Escribir sobre esta compra")).toBeNull();
  });

  it("offers a refund only while the purchase can be refunded", () => {
    const { rerender } = render(details(paid, { refundable: true }));
    expect(link("Pedir devolución")).toBe(
      "mailto:ventas@example.com?subject=Devoluci%C3%B3n%20de%20la%20compra%20compra1",
    );

    rerender(details(paid));
    expect(screen.queryByText("Pedir devolución")).toBeNull();
  });
});

describe("a pending purchase updates itself", () => {
  let hidden = false;

  async function wait(ms: number) {
    await act(() => vi.advanceTimersByTimeAsync(ms));
  }

  async function show(isShown: boolean) {
    hidden = !isShown;
    await act(async () =>
      document.dispatchEvent(new Event("visibilitychange")),
    );
  }

  beforeEach(() => {
    hidden = false;
    refresh.mockReset();
    vi.useFakeTimers();
    vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("reads it every 5 s for 2 minutes and then every 30 s", async () => {
    const readStatus = vi.fn(noChange);
    render(details(purchase, { readStatus }));

    await wait(120_000);
    expect(readStatus).toHaveBeenCalledTimes(24);
    await wait(29_000);
    expect(readStatus).toHaveBeenCalledTimes(24);
    await wait(1_000);
    expect(readStatus).toHaveBeenCalledTimes(25);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("pauses while the tab is hidden and reads it on the way back", async () => {
    const readStatus = vi.fn(noChange);
    render(details(purchase, { readStatus }));

    await show(false);
    await wait(60_000);
    expect(readStatus).not.toHaveBeenCalled();

    await show(true);
    expect(readStatus).toHaveBeenCalledExactlyOnceWith("compra1");
    await wait(5_000);
    expect(readStatus).toHaveBeenCalledTimes(2);
  });

  it("keeps trying after a failed read", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const readStatus = vi
      .fn(noChange)
      .mockRejectedValueOnce(new Error("offline"));
    render(details(purchase, { readStatus }));

    await wait(10_000);

    expect(readStatus).toHaveBeenCalledTimes(2);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("shows the new state, moves focus to the title and stops", async () => {
    const readStatus = vi.fn(async (): Promise<PurchaseStatus> => "paid");
    const { rerender } = render(details(purchase, { readStatus }));
    refresh.mockImplementation(() => rerender(details(paid, { readStatus })));

    await wait(5_000);

    const title = screen.getByRole("heading");
    expect(title.textContent).toBe("Compra completada");
    expect(document.activeElement).toBe(title);
    await wait(60_000);
    expect(readStatus).toHaveBeenCalledTimes(1);
  });

  it("takes no focus on arrival", () => {
    render(details(paid));
    expect(document.activeElement).toBe(document.body);
  });
});

describe("BeforePaying", () => {
  it("promises to lead back only when it knows where", () => {
    const { rerender } = render(
      <BeforePaying seller={seller} returnPath="/opciones" />,
    );
    expect(
      screen.getByText(
        "Al confirmarse el pago. Vuelves a encaja y sigues donde estabas.",
      ),
    ).toBeTruthy();

    rerender(<BeforePaying seller={seller} />);
    expect(screen.getByText("Al confirmarse el pago.")).toBeTruthy();
  });
});

describe("a refunded or reversed purchase", () => {
  it.each([
    ["refund_pending", "Devolución en curso", /no puedes usar los créditos/],
    ["refund_completed", "Compra devuelta", /retiramos los créditos/],
    ["refund_failed", "La devolución falló", /Tus créditos no cambiaron/],
    ["charged_back", "Pago revertido", /Retiramos los créditos que quedaban/],
  ] as const)("says that it is %s", (status, title, text) => {
    render(details({ ...paid, status }));

    expect(screen.getByRole("heading").textContent).toBe(title);
    expect(screen.getByText(text)).toBeTruthy();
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
    expect(link("10 créditos, S/ 12.50")).toBe("/compras/compra1");
    expect(screen.getByText("5 ene. 2027")).toBeTruthy();
    expect(screen.getByText("Pagada")).toBeTruthy();
  });

  it("says that there are none yet", () => {
    render(<OwnPurchases purchases={[]} />);
    expect(screen.getByText("Aún no compraste créditos.")).toBeTruthy();
  });

  it("points to the latest one only while it is unfinished", () => {
    const { rerender } = render(<UnfinishedPurchase latest={purchase} />);
    expect(screen.getByRole("status").textContent).toContain("Pago pendiente");

    rerender(<UnfinishedPurchase latest={paid} />);
    expect(screen.queryByRole("status")).toBeNull();
  });
});
