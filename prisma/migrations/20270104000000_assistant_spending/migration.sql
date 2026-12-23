-- AlterTable
ALTER TABLE "credit_entries" ADD COLUMN     "byAssistant" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "credit_reservations" ADD COLUMN     "byAssistant" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "assistant_limits" (
    "ownerId" TEXT NOT NULL,
    "dailyCredits" INTEGER NOT NULL,

    CONSTRAINT "assistant_limits_pkey" PRIMARY KEY ("ownerId")
);

-- CreateTable
CREATE TABLE "assistant_results" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "operationId" TEXT,
    "request" TEXT NOT NULL,
    "answer" TEXT NOT NULL,
    "homeIds" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "assistant_results_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "assistant_results_ownerId_operationId_key" ON "assistant_results"("ownerId", "operationId");
