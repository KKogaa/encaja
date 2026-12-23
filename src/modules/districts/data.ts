import "server-only";
import { getDb } from "@/server/db";
import type { District } from "./schema";

export function listDistricts(): Promise<District[]> {
  return getDb().district.findMany({
    select: { slug: true, name: true },
    orderBy: { slug: "asc" },
  });
}
