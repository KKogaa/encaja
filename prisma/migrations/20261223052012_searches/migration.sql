-- CreateTable
CREATE TABLE "searches" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "needs" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "searches_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "searches_ownerId_key" ON "searches"("ownerId");
