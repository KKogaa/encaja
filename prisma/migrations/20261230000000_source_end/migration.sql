-- AlterTable
ALTER TABLE "listing_sources" ADD COLUMN     "expiresOn" DATE,
ADD COLUMN     "withdrawnAt" TIMESTAMP(3);
