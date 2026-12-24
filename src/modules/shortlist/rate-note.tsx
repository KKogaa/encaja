import { Hint } from "@/components/field";
import { ErrorNotice } from "@/components/notice";
import { rateText } from "./result-text";
import type { ShortlistResult } from "./schema";

export function RateNote({ rate }: { rate: ShortlistResult["rate"] }) {
  const text = rateText(rate);
  if (!text) return null;
  return rate === "unavailable" ? (
    <ErrorNotice>{text}</ErrorNotice>
  ) : (
    <Hint>{text}</Hint>
  );
}
