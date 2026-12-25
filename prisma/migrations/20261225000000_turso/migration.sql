-- CreateTable
CREATE TABLE "districts" (
    "slug" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "searches" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ownerId" TEXT NOT NULL,
    "needs" JSONB NOT NULL,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "listings" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ownerId" TEXT NOT NULL,
    "facts" JSONB NOT NULL,
    "providedByRenter" JSONB NOT NULL,
    "source" TEXT NOT NULL,
    "permission" TEXT NOT NULL,
    "sourceUrl" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "visits" (
    "listingId" TEXT NOT NULL PRIMARY KEY,
    "ownerId" TEXT NOT NULL,
    "wouldVisit" BOOLEAN NOT NULL,
    "reason" TEXT NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "visits_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "listings" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "listing_sources" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "evidence" TEXT NOT NULL,
    "grantedOn" DATETIME NOT NULL,
    "allowPhotos" BOOLEAN NOT NULL DEFAULT false,
    "allowPaidUse" BOOLEAN NOT NULL DEFAULT false,
    "allowAssistant" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresOn" DATETIME,
    "withdrawnAt" DATETIME
);

-- CreateTable
CREATE TABLE "shared_listings" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sourceId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "facts" JSONB NOT NULL,
    "sourceUrl" TEXT,
    "importedAt" DATETIME NOT NULL,
    CONSTRAINT "shared_listings_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "listing_sources" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "credit_entries" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ownerId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "byAssistant" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "credit_results" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ownerId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "request" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "credit_results_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "credit_entries" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "credit_reservations" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ownerId" TEXT NOT NULL,
    "byAssistant" BOOLEAN NOT NULL DEFAULT false,
    "expiresAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "purchases" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ownerId" TEXT NOT NULL,
    "credits" INTEGER NOT NULL,
    "priceInCentimos" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "providerReference" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paidAt" DATETIME
);

-- CreateTable
CREATE TABLE "refunds" (
    "purchaseId" TEXT NOT NULL PRIMARY KEY,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "refunds_purchaseId_fkey" FOREIGN KEY ("purchaseId") REFERENCES "purchases" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "payment_notices" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "purchaseId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "payment_notices_purchaseId_fkey" FOREIGN KEY ("purchaseId") REFERENCES "purchases" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "assistant_tokens" (
    "ownerId" TEXT NOT NULL PRIMARY KEY,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "assistant_limits" (
    "ownerId" TEXT NOT NULL PRIMARY KEY,
    "dailyCredits" INTEGER NOT NULL
);

-- CreateTable
CREATE TABLE "assistant_results" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ownerId" TEXT NOT NULL,
    "operationId" TEXT,
    "request" TEXT NOT NULL,
    "answer" TEXT NOT NULL,
    "homeIds" JSONB NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "alert_settings" (
    "ownerId" TEXT NOT NULL PRIMARY KEY,
    "monthlyCredits" INTEGER NOT NULL
);

-- CreateTable
CREATE TABLE "alert_digests" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ownerId" TEXT NOT NULL,
    "needs" JSONB NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "alerted_homes" (
    "ownerId" TEXT NOT NULL,
    "homeId" TEXT NOT NULL,
    "digestId" TEXT NOT NULL,

    PRIMARY KEY ("ownerId", "homeId"),
    CONSTRAINT "alerted_homes_digestId_fkey" FOREIGN KEY ("digestId") REFERENCES "alert_digests" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "exchange_rates" (
    "date" DATETIME NOT NULL PRIMARY KEY,
    "solesPerDollar" DECIMAL NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "districts_name_key" ON "districts"("name");

-- CreateIndex
CREATE UNIQUE INDEX "searches_ownerId_key" ON "searches"("ownerId");

-- CreateIndex
CREATE INDEX "listings_ownerId_idx" ON "listings"("ownerId");

-- CreateIndex
CREATE INDEX "visits_ownerId_idx" ON "visits"("ownerId");

-- CreateIndex
CREATE UNIQUE INDEX "shared_listings_sourceId_code_key" ON "shared_listings"("sourceId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "credit_entries_ownerId_key_key" ON "credit_entries"("ownerId", "key");

-- CreateIndex
CREATE INDEX "credit_results_entryId_idx" ON "credit_results"("entryId");

-- CreateIndex
CREATE UNIQUE INDEX "credit_results_ownerId_kind_request_key" ON "credit_results"("ownerId", "kind", "request");

-- CreateIndex
CREATE INDEX "credit_reservations_ownerId_idx" ON "credit_reservations"("ownerId");

-- CreateIndex
CREATE INDEX "purchases_ownerId_idx" ON "purchases"("ownerId");

-- CreateIndex
CREATE INDEX "payment_notices_purchaseId_idx" ON "payment_notices"("purchaseId");

-- CreateIndex
CREATE UNIQUE INDEX "assistant_tokens_tokenHash_key" ON "assistant_tokens"("tokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "assistant_results_ownerId_operationId_key" ON "assistant_results"("ownerId", "operationId");

-- CreateIndex
CREATE INDEX "alert_digests_ownerId_idx" ON "alert_digests"("ownerId");

-- CreateIndex
CREATE INDEX "alerted_homes_digestId_idx" ON "alerted_homes"("digestId");

INSERT INTO "districts" ("slug", "name") VALUES
    ('jesus-maria', 'Jesús María'),
    ('lince', 'Lince'),
    ('miraflores', 'Miraflores'),
    ('san-isidro', 'San Isidro');
