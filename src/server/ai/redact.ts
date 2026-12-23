const email = /[^\s@]+@[^\s@]+\.[^\s@]+/g;
/**
 * Digit groups joined the way phone numbers are written. A dot only joins when
 * nothing follows it, so two sentences never read as one number.
 */
const digitRun = /\+?\(?\d+(?:(?:\.|\s{0,3}[-–/_()]\s{0,3}|\s{1,3})\d+)*/;
const separator = /[\s./_()–-]{0,4}/.source;
const peruvianMobile = `(?:\\+?51${separator})?9(?:${separator}\\d){8}`;
const limaLandline = `(?:0|\\+?51${separator})1(?:${separator}\\d){7}`;
const peruvianPhone = new RegExp(
  `(?<!\\d)\\(?(?:${peruvianMobile}|${limaLandline})(?!\\d)`,
  "g",
);
const landlineWithoutCode = /\d{3}[ ./_()–-]{1,3}\d{4}(?!\d)/.source;
const priceAfterCurrencySign =
  /(?<=(?:(?<!\p{L})S\/\.?|\$)\s{0,2})(?:\d{1,3}[,.]\d{3}|\d{3,5})(?:\.\d\d)?(?!\.?\d)/u
    .source;
const priceOrDigits = new RegExp(
  `((?!${landlineWithoutCode})${priceAfterCurrencySign})|${digitRun.source}`,
  "giu",
);
/**
 * "900 - 1200" and "2.400 - 2.600" are price ranges. A range with more digit
 * groups before it, or another dash after it, is part of a phone number.
 */
const priceRange =
  /(?<!\d\)?[\s./_–-]{0,3})(?:[1-9]\d?[ .]?)?\d[05]0\s{0,3}[-–/]\s{0,3}(?:[1-9]\d?[ .]?)?\d[05]0(?!\d|\s{0,3}[-–/]\s{0,3}\d)/g;

const roundPrices = /\d[05]0\s+\d\d[05]0(?!\d)/.source;
const wrappedLandline = new RegExp(
  `(?<!\\d)(?!${roundPrices})\\d{3}\\s+\\d{4}(?!\\d)`,
  "g",
);

function isPhone(run: string): boolean {
  return run.replace(priceRange, "").replace(/\D/g, "").length >= 7;
}

function redactRun(run: string): string {
  if (!isPhone(run)) return run;
  if (!run.includes("\n") || run.startsWith("+")) return "[teléfono]";
  return run
    .replace(wrappedLandline, "[teléfono]")
    .split("\n")
    .map((line) => (isPhone(line) ? "[teléfono]" : line))
    .join("\n");
}

/** Removes emails and phone numbers before text leaves the server. */
export function redactContacts(text: string): string {
  return text
    .replace(email, "[correo]")
    .replace(peruvianPhone, "[teléfono]")
    .replace(priceOrDigits, (run, amount) => amount ?? redactRun(run));
}
