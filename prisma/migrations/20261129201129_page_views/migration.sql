-- The pages somebody opens (2026-11-29; the vault's item "setup timestamps for everything"): a
-- row for each page of the hub that a signed-in person reads, with the time: what they looked
-- at, where `history` has what they did. A log itself, so it has no trigger `history`
-- (prisma/history.test.ts, UNRECORDED). It goes with its person. A new table: nothing that was
-- there changes.
-- CreateTable
CREATE TABLE "page_views" (
    "id" BIGSERIAL NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "user_id" TEXT NOT NULL,
    "path" TEXT NOT NULL,

    CONSTRAINT "page_views_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "page_views_user_id_at_idx" ON "page_views"("user_id", "at");

-- AddForeignKey
ALTER TABLE "page_views" ADD CONSTRAINT "page_views_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

