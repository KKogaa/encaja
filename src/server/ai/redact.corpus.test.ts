// @vitest-environment node
import { describe, expect, it } from "vitest";
import { redactContacts } from "./redact";

type Case = { text: string; survivingDigits: string };

type Known = { bug: string; inputs: RegExp; count: number };

const knownLeaks: Known[] = [
  {
    bug: "after a 9xx price, a mobile keeps its last group",
    inputs: /^(?:S\/|US\$) 9\d\d[ \n]9/,
    count: 80,
  },
  {
    bug: "after a 9xx price, an (044) landline keeps its last group",
    inputs: /^(?:S\/|US\$) 9\d\d[ \n]\(044\)/,
    count: 70,
  },
  {
    bug: "after a currency sign, 950 / 100 200 wrapped after 950 is kept whole",
    inputs: /^(?:S\/ |Cel \$)950\n100 200$/,
    count: 2,
  },
  {
    bug: "after a currency sign, a wrapped 7-digit landline is kept whole",
    inputs: /^(?:S\/ |Cel \$)445\n2233$/,
    count: 2,
  },
];

const knownEatenPrices: Known[] = [
  {
    bug: "a +51 regional landline takes the area on the next line",
    inputs: /^Cel \+51\D{0,3}44\D{0,3}223344\n70 m2$/,
    count: 11,
  },
  {
    bug: "a bare 12500 or x.00 amount joins the number after it",
    inputs: /^(?:12500|1950\.00|2,500\.00) (?:90 m2|2 cuartos)$/,
    count: 4,
  },
  {
    bug: "a 900 / 1200 range joins the area after it",
    inputs: /900 \/ 1200(?:\n65| 90) m2$/,
    count: 4,
  },
];

const shownFailures = 30;

const separators = ["", " ", "  ", "-", " - ", ".", "/", "–", "_"];

const phoneGroups = [
  ["987", "654", "321"],
  ["950", "100", "200"],
  ["987", "654", "300"],
  ["968", "985", "166"],
  ["+51", "987", "654", "321"],
  ["01", "445", "2233"],
  ["(01)", "234", "5678"],
  ["01", "250", "1500"],
  ["+51", "1", "445", "2233"],
  ["445", "2233"],
  ["044", "223344"],
  ["(044)", "223", "344"],
  ["+51", "44", "223344"],
];

function splitOverLines(groups: string[]): string[] {
  return groups
    .slice(1)
    .map(
      (_, index) =>
        `${groups.slice(0, index + 1).join(" ")}\n${groups.slice(index + 1).join(" ")}`,
    );
}

const phones = phoneGroups.flatMap((groups) => [
  ...separators.map((separator) => groups.join(separator)),
  ...splitOverLines(groups),
]);

const prices = ["S/ 950", "S/ 995", "S/ 1,950", "S/ 2500", "US$ 900"];
const secondPhones = ["987 654 321", "976-543-210", "01 445 2233"];

const digitsOf = (text: string) => text.replace(/\D/g, "");

function plantContacts(frame: string, ...planted: string[]): Case {
  return {
    text: planted.reduce(
      (text, phone) => text.replace("{}", () => phone),
      frame,
    ),
    survivingDigits: digitsOf(frame),
  };
}

const phoneFrames = [
  "{}",
  "Llama al {} hoy",
  "Informes/ {}",
  "Informes/{}",
  "Citas/ {}",
  "S/ {}",
  "Cel ${}",
  "Cel {}\n70 m2",
  ...prices.flatMap((price) => [
    `${price} {}`,
    `${price}\n{}`,
    `{} ${price}`,
    `{}\n${price}`,
  ]),
];

const pairFrames = [
  "Cel {} {}",
  "Cel {} / {}",
  "Cel {} - {}",
  "Cel {}\n{}",
  "S/ 950 {} / {}",
];

const phoneCases = phones.flatMap((phone) => [
  ...phoneFrames.map((frame) => plantContacts(frame, phone)),
  ...pairFrames.flatMap((frame) =>
    secondPhones.map((second) => plantContacts(frame, phone, second)),
  ),
]);

const emails = [
  "ana@correo.pe",
  "ana.perez+avisos@correo.com.pe",
  "a_b-9@mi-dominio.example",
  "987654321@correo.pe",
];
const emailFrames = [
  "{}",
  "Escribe a {} hoy",
  "Informes/{}",
  "Citas/ {}",
  "S/ {}",
  "${}",
  "S/ 950 {}",
  "{}\nS/ 950",
];
const emailCases = emails.flatMap((email) =>
  emailFrames.map((frame) => ({ email, ...plantContacts(frame, email) })),
);

const amounts = [
  "350",
  "800",
  "950",
  "995",
  "1200",
  "1,950",
  "2.500",
  "2500",
  "12500",
  "1950.00",
  "2,500.00",
];
const signs = ["", "S/ ", "S/. ", "S/", "$", "US$ "];
const ranges = [
  ["900", "1200"],
  ["800", "1500"],
  ["2000", "2500"],
  ["2.400", "2.600"],
  ["1,250", "1,800"],
  ["2350", "2800"],
];
const rangeJoins = ["-", " - ", " – ", " / ", " a "];

const priceShapes = [
  ...signs.flatMap((sign) => amounts.map((amount) => `${sign}${amount}`)),
  ...["", "S/ "].flatMap((sign) =>
    ranges.flatMap(([low, high]) =>
      rangeJoins.map((join) => `${sign}${low}${join}${high}`),
    ),
  ),
];

const priceFrames = [
  "{}",
  "Alquiler {} mensual",
  "{}\n65 m2",
  "{}\n120 m2",
  "{}\n350 mantenimiento",
  "{}\n2500",
  "{} 90 m2",
  "Área 120 m2\n{}",
  "{}\n3 cuartos",
  "{} 2 cuartos",
];

const priceCases = priceShapes.flatMap((price) =>
  priceFrames.map((frame) => frame.replace("{}", () => price)),
);

const leaks = [
  ...phoneCases
    .filter(({ text, survivingDigits }) => {
      const left = digitsOf(redactContacts(text));
      return left !== survivingDigits && left.length >= survivingDigits.length;
    })
    .map(({ text }) => text),
  ...emailCases
    .filter(({ text, email }) => {
      const redacted = redactContacts(text);
      return email.split("@").some((part) => redacted.includes(part));
    })
    .map(({ text }) => text),
];

const eatenPrices = [
  ...phoneCases
    .filter(
      ({ text, survivingDigits }) =>
        digitsOf(redactContacts(text)).length < survivingDigits.length,
    )
    .map(({ text }) => text),
  ...priceCases.filter((text) => redactContacts(text) !== text),
];

function listed(inputs: string[]): string[] {
  const lines = inputs
    .slice(0, shownFailures)
    .map(
      (text) =>
        `${JSON.stringify(text)} -> ${JSON.stringify(redactContacts(text))}`,
    );
  const hidden = inputs.length - lines.length;
  return hidden > 0 ? [...lines, `and ${hidden} more`] : lines;
}

function differenceFromKnown(failing: string[], known: Known[]): string {
  const found = [...new Set(failing)];
  const added = found.filter(
    (text) => !known.some(({ inputs }) => inputs.test(text)),
  );
  const changed = known.flatMap(({ bug, inputs, count }) => {
    const matched = found.filter((text) => inputs.test(text));
    return matched.length === count
      ? []
      : [
          `Known "${bug}": ${count} expected, ${matched.length} fail`,
          ...listed(matched),
        ];
  });
  return [...listed(added), ...changed].join("\n");
}

describe("redactContacts over every phone, email and price shape", () => {
  it("leaves no planted contact", () => {
    expect(differenceFromKnown(leaks, knownLeaks)).toBe("");
  });

  it("keeps every price", () => {
    expect(differenceFromKnown(eatenPrices, knownEatenPrices)).toBe("");
  });
});
