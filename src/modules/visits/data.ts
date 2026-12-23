import "server-only";
import { getDb } from "@/server/db";
import { visitsSchema, type VisitAnswer, type Visits } from "./schema";

export async function getOwnVisits(ownerId: string): Promise<Visits> {
  const rows = await getDb().visit.findMany({ where: { ownerId } });
  return visitsSchema.parse(
    Object.fromEntries(rows.map((row) => [row.listingId, row])),
  );
}

export async function saveOwnVisit(
  ownerId: string,
  { listingId, wouldVisit, reason }: VisitAnswer,
): Promise<"saved" | "missing"> {
  const db = getDb();
  const listing = await db.listing.findFirst({
    where: { id: listingId, ownerId },
    select: { id: true },
  });
  if (!listing) return "missing";
  await db.visit.upsert({
    where: { listingId },
    create: { listingId, ownerId, wouldVisit, reason },
    update: { wouldVisit, reason },
  });
  return "saved";
}
