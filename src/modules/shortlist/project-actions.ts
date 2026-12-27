"use server";

import { purchaseNeedsSchema } from "@/modules/needs/schema";
import { searchProjects, type ProjectSelection } from "./project-search";

/** Public: a signed-out visitor's needs are used to match and then dropped. */
export async function selectProjectsAction(
  input: unknown,
): Promise<ProjectSelection> {
  const needs = purchaseNeedsSchema.safeParse(input);
  // A thrown ZodError is logged and can quote what was sent.
  if (!needs.success) throw new Error("The needs are not valid");
  return searchProjects(needs.data);
}
