import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { accountMark } from "@/server/account-mark";
import { inWriteTransaction } from "@/server/write-transaction";

export async function isAccountDeleted(
  db: Prisma.TransactionClient,
  ownerId: string,
): Promise<boolean> {
  const mark = accountMark(ownerId);
  return (await db.deletedAccount.count({ where: { mark } })) > 0;
}

/** Every table with an ownerId has to be emptied here. */
export async function deleteAccountData(ownerId: string): Promise<void> {
  const mark = accountMark(ownerId);
  await inWriteTransaction(async (db) => {
    await db.connectedAssistant.deleteMany({ where: { ownerId } });
    await db.deletedAccount.upsert({
      where: { mark },
      create: { mark },
      update: {},
    });
    await db.assistantToken.deleteMany({ where: { ownerId } });
    await db.assistantLimit.deleteMany({ where: { ownerId } });
    await db.assistantResult.deleteMany({ where: { ownerId } });
    await db.alertSetting.deleteMany({ where: { ownerId } });
    await db.alertedHome.deleteMany({ where: { ownerId } });
    await db.alertDigest.deleteMany({ where: { ownerId } });
    await db.savedHome.deleteMany({ where: { ownerId } });
    await db.purchase.deleteMany({ where: { ownerId } });
    await db.creditReservation.deleteMany({ where: { ownerId } });
    await db.creditResult.deleteMany({ where: { ownerId } });
    await db.creditEntry.deleteMany({ where: { ownerId } });
    await db.visit.deleteMany({ where: { ownerId } });
    await db.search.deleteMany({ where: { ownerId } });
    await db.listing.deleteMany({ where: { ownerId } });
    await db.saleListing.deleteMany({ where: { ownerId } });
  });
}
