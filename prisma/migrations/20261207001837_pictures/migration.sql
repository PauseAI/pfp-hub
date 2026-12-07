-- Pictures in texts (rule 68; Simon's ask of 2026-12-07): "Add a picture" beside every field of
-- markdown stores one here, which the text shows by its address. No history trigger: history
-- would hold its bytes a second time, a picture never changes, and the text that shows it is
-- recorded (UNRECORDED in prisma/history.test.ts). It names nobody, so nothing of it goes with
-- a deleted person.

-- CreateTable
CREATE TABLE "pictures" (
    "id" TEXT NOT NULL,
    "bytes" BYTEA NOT NULL,
    "type" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pictures_pkey" PRIMARY KEY ("id")
);

