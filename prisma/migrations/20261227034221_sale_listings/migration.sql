-- CreateTable
CREATE TABLE "sale_listings" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ownerId" TEXT NOT NULL,
    "facts" JSONB NOT NULL,
    "providedByRenter" JSONB NOT NULL,
    "source" TEXT NOT NULL,
    "permission" TEXT NOT NULL,
    "sourceUrl" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE INDEX "sale_listings_ownerId_idx" ON "sale_listings"("ownerId");

