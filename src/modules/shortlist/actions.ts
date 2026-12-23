"use server";

import { explainShortlist } from "./explain-shortlist";
import type { Importance } from "./schema";

export async function explainShortlistAction(
  input: unknown,
): Promise<Importance[]> {
  return explainShortlist(input);
}
