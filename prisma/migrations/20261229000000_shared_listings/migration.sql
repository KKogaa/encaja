-- CreateTable
CREATE TABLE "listing_sources" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "evidence" TEXT NOT NULL,
    "grantedOn" DATE NOT NULL,
    "allowPhotos" BOOLEAN NOT NULL DEFAULT false,
    "allowPaidUse" BOOLEAN NOT NULL DEFAULT false,
    "allowAssistant" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "listing_sources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shared_listings" (
    "id" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "facts" JSONB NOT NULL,
    "sourceUrl" TEXT,
    "importedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shared_listings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "shared_listings_sourceId_code_key" ON "shared_listings"("sourceId", "code");

-- AddForeignKey
ALTER TABLE "shared_listings" ADD CONSTRAINT "shared_listings_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "listing_sources"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
