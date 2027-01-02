"use server";

import { revalidatePath } from "next/cache";
import { listDistricts } from "@/modules/districts/data";
import { searchNeedsSchema } from "@/modules/needs/schema";
import { readLiveSavedHomes } from "@/modules/saved-homes/live-homes";
import {
  browserHomesInputSchema,
  type SavedHomeView,
} from "@/modules/saved-homes/schema";
import { withDistances } from "@/modules/shortlist/home-distances";
import { requireUser } from "@/server/auth";
import { openOwnComparison, type Opening } from "./own-comparison";

export async function compareAction(input: unknown): Promise<Opening> {
  const user = await requireUser();
  const opening = await openOwnComparison(user.id, input);
  revalidatePath("/comparar");
  return opening;
}

export async function readSavedToCompareAction(
  needsInput: unknown,
  homesInput: unknown,
): Promise<SavedHomeView[]> {
  const needs = searchNeedsSchema.safeParse(needsInput);
  // A thrown ZodError is logged and can quote what was sent.
  if (!needs.success) throw new Error("The needs are not valid");
  const homes = browserHomesInputSchema.parse(homesInput);
  const [views, districts] = await Promise.all([
    readLiveSavedHomes(
      homes.map(({ id, kind, district, savedAt }) => ({
        homeId: id,
        kind,
        district,
        savedAt: new Date(savedAt),
      })),
    ),
    listDistricts(),
  ]);
  const rentals = views.flatMap((view) =>
    view.status === "live" && (view.kind === "home" || view.kind === "room")
      ? [view.home]
      : [],
  );
  const located = await withDistances({
    needs: needs.data,
    listings: rentals,
    districts,
  });
  const byId = new Map(located.listings.map((home) => [home.id, home]));
  return views.map((view) => {
    if (view.status !== "live") return view;
    if (view.kind !== "home" && view.kind !== "room") return view;
    return { ...view, home: byId.get(view.home.id) ?? view.home };
  });
}
