-- CreateTable
CREATE TABLE "districts" (
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "districts_pkey" PRIMARY KEY ("slug")
);

-- CreateIndex
CREATE UNIQUE INDEX "districts_name_key" ON "districts"("name");

-- Districts covered by the first version
INSERT INTO "districts" ("slug", "name") VALUES
    ('jesus-maria', 'Jesús María'),
    ('miraflores', 'Miraflores'),
    ('san-isidro', 'San Isidro');
