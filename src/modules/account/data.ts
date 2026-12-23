import "server-only";
import { getDb } from "@/server/db";

/** Every table with an ownerId has to be emptied here. */
export async function deleteAccountData(ownerId: string): Promise<void> {
  const db = getDb();
  await db.$transaction([
    db.assistantToken.deleteMany({ where: { ownerId } }),
    db.assistantLimit.deleteMany({ where: { ownerId } }),
    db.assistantResult.deleteMany({ where: { ownerId } }),
    db.alertSetting.deleteMany({ where: { ownerId } }),
    db.alertedHome.deleteMany({ where: { ownerId } }),
    db.alertDigest.deleteMany({ where: { ownerId } }),
    db.purchase.deleteMany({ where: { ownerId } }),
    db.creditReservation.deleteMany({ where: { ownerId } }),
    db.creditResult.deleteMany({ where: { ownerId } }),
    db.creditEntry.deleteMany({ where: { ownerId } }),
    db.visit.deleteMany({ where: { ownerId } }),
    db.search.deleteMany({ where: { ownerId } }),
    db.listing.deleteMany({ where: { ownerId } }),
  ]);
}
