const email = /[^\s@]+@[^\s@]+\.[^\s@]+/g;
/**
 * Digit groups joined the way phone numbers are written. A dot only joins when
 * nothing follows it, so two sentences never read as one number.
 */
const digitRun = /\+?\(?\d+(?:(?:\.|\s{0,3}[-–/_()]\s{0,3}|\s{1,3})\d+)*/;
const separator = /[\s./_()–-]{0,4}/.source;
const currencySign = /(?:(?<!\p{L})S\/\.?|\$)\s{0,2}/u.source;
const twoMobiles = `9(?:${separator}\\d){8}[\\s./_()–-]{1,4}9(?:${separator}\\d){8}(?!\\d)`;
/** "950" before a phone, "900 - 1200" and "950.00" are prices, not a mobile. */
const priceFirst = `(?!${twoMobiles})9\\d0(?:[\\s./_()–-]{1,4}9(?:${separator}\\d){8}(?!\\d)|\\s{0,3}[-–]\\s{0,3}[1-9][ .]?\\d[05]0(?!\\d)|\\.00(?!\\d))`;
const consistentlySeparatedMobile = [
  /9\d\d\s{0,4}\d{3}\s{0,4}\d{3}/.source,
  /9\d\d(?<join>\s?[-–/_.]\s?)\d{3}\k<join>\d{3}/.source,
].join("|");
const landline = `0(?:1(?:${separator}\\d){7}|[4-8]\\d(?:${separator}\\d){6})`;
const landlineWithoutCode = /[2-7]\d{2}[ .\/_()–\-]{1,3}\d{4}(?!\d)/u.source;
const followingPhone = `(?:9(?:${separator}\\d){8}|${landline}|${landlineWithoutCode})(?!\\d)`;
const mobileBeforePhone = `9(?:${separator}\\d){8}[\\s./_()–-]{1,4}\\(?${followingPhone}`;
const area = /[^\S\n]{0,3}(?:m[2²t]|metros)/u.source;
const priceBeforeWholePhone = `(?<=${currencySign})(?!${mobileBeforePhone})9\\d\\d\\s{1,3}\\(?(?:${consistentlySeparatedMobile}|${landline})(?!\\d|${area})`;
const peruvianMobile = `(?:\\+?51${separator})?(?!${priceFirst}|${priceBeforeWholePhone})9(?:${separator}\\d){8}`;
const limaLandline = `(?:0|\\+?51${separator})1(?:${separator}\\d){7}`;
const regionalLandline = `0[4-8]\\d(?:${separator}\\d){6}`;
const priceEndingItsLine = `(?<=${currencySign})\\d\\d0[^\\S\\n]*\\n`;
const peruvianPhone = new RegExp(
  `(?<!\\d[.,]?)(?!${priceEndingItsLine}|51\\d\\d(?!\\d))\\(?(?:${peruvianMobile}|${limaLandline}|${regionalLandline})(?!\\d)`,
  "giu",
);
const amount = /(?:\d{1,3}[,.]\d{3}|\d{3,5})(?:\.\d\d)?(?!\.?\d)/u.source;
const priceOrDigits = new RegExp(
  `((?<=${currencySign})(?!${landlineWithoutCode})${amount})|${digitRun.source}`,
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
  `(?<!\\d)(?!${roundPrices})[2-7]\\d{2}\\s+\\d{4}(?!\\d)`,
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
    .replace(priceOrDigits, (run, price) => price ?? redactRun(run));
}
