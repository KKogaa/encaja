-- CreateTable
CREATE TABLE "visits" (
    "listingId" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "wouldVisit" BOOLEAN NOT NULL,
    "reason" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "visits_pkey" PRIMARY KEY ("listingId")
);

-- CreateIndex
CREATE INDEX "visits_ownerId_idx" ON "visits"("ownerId");

-- AddForeignKey
ALTER TABLE "visits" ADD CONSTRAINT "visits_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "listings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
