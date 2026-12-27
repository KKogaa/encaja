export function todayInLima(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Lima" });
}
