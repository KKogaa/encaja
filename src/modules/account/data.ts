import "server-only";
import { getDb } from "@/server/db";

/** Every table with an ownerId has to be emptied here. */
export async function deleteAccountData(ownerId: string): Promise<void> {
  const db = getDb();
  await db.$transaction([
    db.visit.deleteMany({ where: { ownerId } }),
    db.search.deleteMany({ where: { ownerId } }),
    db.listing.deleteMany({ where: { ownerId } }),
  ]);
}
