CREATE TABLE "exchange_rates" (
    "date" DATE NOT NULL,
    "solesPerDollar" DECIMAL(8,4) NOT NULL,

    CONSTRAINT "exchange_rates_pkey" PRIMARY KEY ("date")
);
