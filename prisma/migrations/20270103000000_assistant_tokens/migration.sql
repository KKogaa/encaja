-- CreateTable
CREATE TABLE "assistant_tokens" (
    "ownerId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "assistant_tokens_pkey" PRIMARY KEY ("ownerId")
);

-- CreateIndex
CREATE UNIQUE INDEX "assistant_tokens_tokenHash_key" ON "assistant_tokens"("tokenHash");
