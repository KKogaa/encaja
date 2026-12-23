import { rateText } from "./result-text";
import type { ShortlistResult } from "./schema";

export function RateNote({ rate }: { rate: ShortlistResult["rate"] }) {
  const text = rateText(rate);
  if (!text) return null;
  return rate === "unavailable" ? (
    <p role="alert">{text}</p>
  ) : (
    <p className="text-sm">{text}</p>
  );
}
