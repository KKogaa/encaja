const email = /[^\s@]+@[^\s@]+\.[^\s@]+/g;
/** Digit groups joined the way phone numbers are written. */
const digitRun = /\+?\(?\d+(?:(?:\)\s?|\s?-\s?|[ .])\(?\d+)*/g;

/** "2500 - 3000" is a price range, not a phone number. */
function isAmounts(run: string): boolean {
  return run.match(/\d+/g)!.every((group) => /(00|50)$/.test(group));
}

function isPhone(run: string): boolean {
  return run.replace(/\D/g, "").length >= 7 && !isAmounts(run);
}

/** Removes emails and phone numbers before text leaves the server. */
export function redactContacts(text: string): string {
  return text
    .replace(email, "[correo]")
    .replace(digitRun, (run) => (isPhone(run) ? "[teléfono]" : run));
}
