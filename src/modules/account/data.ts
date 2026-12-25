import "server-only";
import { inWriteTransaction } from "@/server/write-transaction";

/** Every table with an ownerId has to be emptied here. */
export async function deleteAccountData(ownerId: string): Promise<void> {
  await inWriteTransaction(async (db) => {
    await db.assistantToken.deleteMany({ where: { ownerId } });
    await db.assistantLimit.deleteMany({ where: { ownerId } });
    await db.assistantResult.deleteMany({ where: { ownerId } });
    await db.alertSetting.deleteMany({ where: { ownerId } });
    await db.alertedHome.deleteMany({ where: { ownerId } });
    await db.alertDigest.deleteMany({ where: { ownerId } });
    await db.purchase.deleteMany({ where: { ownerId } });
    await db.creditReservation.deleteMany({ where: { ownerId } });
    await db.creditResult.deleteMany({ where: { ownerId } });
    await db.creditEntry.deleteMany({ where: { ownerId } });
    await db.visit.deleteMany({ where: { ownerId } });
    await db.search.deleteMany({ where: { ownerId } });
    await db.listing.deleteMany({ where: { ownerId } });
  });
}
