-- AlterTable
ALTER TABLE "listings" ADD COLUMN     "providedByRenter" TEXT[] DEFAULT ARRAY[]::TEXT[];
