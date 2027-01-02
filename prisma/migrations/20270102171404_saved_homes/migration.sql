-- CreateTable
CREATE TABLE "saved_homes" (
    "ownerId" TEXT NOT NULL,
    "homeId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "district" TEXT,
    "priceAmount" REAL,
    "priceCurrency" TEXT,
    "savedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY ("ownerId", "homeId")
);

