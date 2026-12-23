-- CreateTable
CREATE TABLE "alert_settings" (
    "ownerId" TEXT NOT NULL,
    "monthlyCredits" INTEGER NOT NULL,

    CONSTRAINT "alert_settings_pkey" PRIMARY KEY ("ownerId")
);

-- CreateTable
CREATE TABLE "alert_digests" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "needs" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "alert_digests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "alerted_homes" (
    "ownerId" TEXT NOT NULL,
    "homeId" TEXT NOT NULL,
    "digestId" TEXT NOT NULL,

    CONSTRAINT "alerted_homes_pkey" PRIMARY KEY ("ownerId","homeId")
);

-- CreateIndex
CREATE INDEX "alert_digests_ownerId_idx" ON "alert_digests"("ownerId");

-- CreateIndex
CREATE INDEX "alerted_homes_digestId_idx" ON "alerted_homes"("digestId");

-- AddForeignKey
ALTER TABLE "alerted_homes" ADD CONSTRAINT "alerted_homes_digestId_fkey" FOREIGN KEY ("digestId") REFERENCES "alert_digests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

