-- Marking a task done takes where its result is: a link or a short note (2026-11-28; the
-- vault's project ",get protest project template live on the hub", Spec 11). A new column,
-- empty on every task there is: nothing that was there changes.
ALTER TABLE "tasks" ADD COLUMN "result" TEXT NOT NULL DEFAULT '';
