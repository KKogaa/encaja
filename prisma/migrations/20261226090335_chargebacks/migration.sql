-- AlterTable
ALTER TABLE "purchases" ADD COLUMN "partiallyRefundedAt" DATETIME;

-- CreateTable
CREATE TABLE "chargebacks" (
    "purchaseId" TEXT NOT NULL PRIMARY KEY,
    "status" TEXT NOT NULL DEFAULT 'charged_back',
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "chargebacks_purchaseId_fkey" FOREIGN KEY ("purchaseId") REFERENCES "purchases" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

