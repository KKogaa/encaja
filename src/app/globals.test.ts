import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

const css = readFileSync("src/app/globals.css", "utf8");

type Color = [number, number, number];
type Scheme = 0 | 1;

function hex(value: string): Color {
  return [1, 3, 5].map((at) => parseInt(value.slice(at, at + 2), 16)) as Color;
}

function token(name: string, scheme: Scheme): Color {
  const declared = new RegExp(`--page-${name}:\\s*([^;]+);`).exec(css);
  if (!declared?.[1]) throw new Error(`no token ${name}`);
  return resolve(declared[1].replace(/\s+/g, " ").trim(), scheme);
}

function resolve(value: string, scheme: Scheme): Color {
  if (value.startsWith("color-mix(")) return mixed(value, scheme);
  if (value.startsWith("var(")) return token(value.slice(11, -1), scheme);
  const either = value.match(/#\w+/g) ?? [];
  const chosen = either[scheme] ?? either[0];
  if (!chosen) throw new Error(`unreadable color ${value}`);
  return hex(chosen);
}

function mixed(value: string, scheme: Scheme): Color {
  const [, first = "", second = ""] = value
    .slice("color-mix(".length, value.lastIndexOf(")"))
    .split(",")
    .map((part) => part.trim());
  const share = (part: string) => /(\d+)%$/.exec(part)?.[1];
  const color = (part: string) => resolve(part.replace(/\s*\d+%$/, ""), scheme);
  const of = share(first);
  const firstShare = of ? Number(of) / 100 : 1 - Number(share(second)) / 100;
  const other = color(second);
  return color(first).map(
    (channel, at) => channel * firstShare + other[at]! * (1 - firstShare),
  ) as Color;
}

function luminance(color: Color): number {
  const [r = 0, g = 0, b = 0] = color.map((channel) => {
    const share = channel / 255;
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(first: Color, second: Color): number {
  const one = luminance(first);
  const two = luminance(second);
  return (Math.max(one, two) + 0.05) / (Math.min(one, two) + 0.05);
}

const text: Record<string, string[]> = {
  foreground: [
    "background",
    "card",
    "tint",
    "tint-strong",
    "danger-tint",
    "line",
  ],
  muted: ["background", "card", "tint", "tint-strong", "wait"],
  primary: ["background", "card", "tint-strong", "quiet-pressed", "wait"],
  "on-primary": ["primary"],
  "on-band": ["band"],
  "on-action": ["action", "action-hover", "action-pressed"],
  "on-wait": ["wait"],
  danger: ["background", "card", "danger-tint", "danger-quiet-pressed"],
  "on-danger": ["danger", "danger-hover", "danger-pressed"],
};

const edges: Record<string, string[]> = {
  "action-edge": ["card", "background"],
  action: ["band"],
  focus: ["background", "card", "wait", "danger-tint", "line", "tint-strong"],
};

const pairs = (table: Record<string, string[]>) =>
  Object.entries(table).flatMap(([front, backs]) =>
    backs.map((back) => [front, back] as const),
  );

describe.each([
  ["light", 0],
  ["dark", 1],
] as const)("in %s", (_, scheme) => {
  test.each(pairs(text))("%s reads on %s", (front, back) => {
    expect(
      contrast(token(front, scheme), token(back, scheme)),
    ).toBeGreaterThanOrEqual(4.5);
  });

  test.each(pairs(edges))("%s shows against %s", (front, back) => {
    expect(
      contrast(token(front, scheme), token(back, scheme)),
    ).toBeGreaterThanOrEqual(3);
  });

  test("the focus ring shows on the title band", () => {
    const ring = /\.on-band \{\s*--page-focus: (#\w+);/.exec(css);

    expect(
      contrast(hex(ring?.[1] ?? ""), token("band", scheme)),
    ).toBeGreaterThanOrEqual(3);
  });
});
