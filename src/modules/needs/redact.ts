const email = /[^\s@]+@[^\s@]+\.[^\s@]+/g;
/**
 * Digit groups joined the way phone numbers are written. A dot only joins when
 * nothing follows it, so two sentences never read as one number.
 */
const digitRun = /\+?\(?\d+(?:(?:\.|\s{0,3}[-–/_()]\s{0,3}|\s{1,3})\d+)*/g;
/**
 * "900 - 1200" and "2.400 - 2.600" are price ranges. A range with more digit
 * groups before it, or another dash after it, is part of a phone number.
 */
const priceRange =
  /(?<!\d\)?[\s./_–-]{0,3})(?:[1-9]\d?[ .]?)?\d[05]0\s{0,3}[-–/]\s{0,3}(?:[1-9]\d?[ .]?)?\d[05]0(?!\d|\s{0,3}[-–/]\s{0,3}\d)/g;

function isPhone(run: string): boolean {
  return run.replace(priceRange, "").replace(/\D/g, "").length >= 7;
}

/** Removes emails and phone numbers before text leaves the server. */
export function redactContacts(text: string): string {
  return text
    .replace(email, "[correo]")
    .replace(digitRun, (run) => (isPhone(run) ? "[teléfono]" : run));
}
