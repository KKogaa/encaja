-- CreateTable
CREATE TABLE "credit_entries" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "credit_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "credit_results" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "request" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "credit_results_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "credit_reservations" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "credit_reservations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "credit_entries_ownerId_key_key" ON "credit_entries"("ownerId", "key");

-- CreateIndex
CREATE INDEX "credit_results_entryId_idx" ON "credit_results"("entryId");

-- CreateIndex
CREATE UNIQUE INDEX "credit_results_ownerId_kind_request_key" ON "credit_results"("ownerId", "kind", "request");

-- CreateIndex
CREATE INDEX "credit_reservations_ownerId_idx" ON "credit_reservations"("ownerId");

-- AddForeignKey
ALTER TABLE "credit_results" ADD CONSTRAINT "credit_results_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "credit_entries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

