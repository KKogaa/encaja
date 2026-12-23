"use server";

import type { AdjustReading } from "./adjust-request";
import { explainShortlist } from "./explain-shortlist";
import { readRequest } from "./read-request";
import type { Importance } from "./schema";

/** Public, like the shortlist: it reads and writes no user data. */
export async function readAdjustmentAction(
  input: unknown,
): Promise<AdjustReading> {
  return readRequest(input);
}

export async function explainShortlistAction(
  input: unknown,
): Promise<Importance[]> {
  return explainShortlist(input);
}
