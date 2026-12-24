import { afterEach, expect, test, vi } from "vitest";
import { auditPage } from "./shots-audit.mjs";

// jsdom has no layout, so each element states its height.
function audit(html: string) {
  document.body.innerHTML = html;
  Element.prototype.checkVisibility = () => true;
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      const height = Number(this.getAttribute("data-height") ?? 0);
      return { width: height && 100, height } as DOMRect;
    },
  );
  return auditPage().small;
}

afterEach(() => vi.restoreAllMocks());

test("reports what can be tapped and is under 44px tall", () => {
  const small = audit(
    '<button data-height="30">Guardar</button><a href="/" data-height="44">Inicio</a>',
  );

  expect(small).toEqual(['"Guardar" 30px']);
});

test("allows the marked link down to its own height", () => {
  const small = audit(
    '<a href="/a" data-compact-target="31" data-height="31">Aviso</a>' +
      '<a href="/b" data-compact-target="31" data-height="24">Roto</a>',
  );

  expect(small).toEqual(['"Roto" 24px']);
});

test("measures a checkbox by its label", () => {
  const small = audit(
    '<label data-height="44"><input type="checkbox" data-height="16">Ascensor</label>',
  );

  expect(small).toEqual([]);
});
