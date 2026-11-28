-- A task's steps, short lines to tick on its page, and its due date, which whoever manages the
-- project sets (2026-11-28; the vault's project ",get protest project template live on the
-- hub", Spec 17 and 18). A new column, empty on every task there is, and a new table: nothing
-- that was there changes.
ALTER TABLE "tasks" ADD COLUMN "due" DATE;

CREATE TABLE "task_steps" (
    "id" TEXT NOT NULL,
    "task_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "done" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "task_steps_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "task_steps_task_id_position_idx" ON "task_steps"("task_id", "position");

ALTER TABLE "task_steps" ADD CONSTRAINT "task_steps_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;
