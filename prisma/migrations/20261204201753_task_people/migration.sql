-- A task's people (2026-12-04; the vault's item "let several people claim one hub task and
-- replace Open with a Claim button"): any number of them, equals, in the order they got it,
-- where `tasks.assignee_id` named its one person; and how many it needs, 1 as before. Each
-- task's person is carried over, from the moment of this migration, and the column goes.

-- CreateTable
CREATE TABLE "task_people" (
    "task_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "task_people_pkey" PRIMARY KEY ("task_id","user_id")
);

-- CreateIndex
CREATE INDEX "task_people_user_id_idx" ON "task_people"("user_id");

-- AddForeignKey
ALTER TABLE "task_people" ADD CONSTRAINT "task_people_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_people" ADD CONSTRAINT "task_people_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Each task's one person, before the column goes.
INSERT INTO "task_people" ("task_id", "user_id")
SELECT "id", "assignee_id" FROM "tasks" WHERE "assignee_id" IS NOT NULL;

-- DropForeignKey
ALTER TABLE "tasks" DROP CONSTRAINT "tasks_assignee_id_fkey";

-- AlterTable
ALTER TABLE "tasks" DROP COLUMN "assignee_id",
ADD COLUMN     "people_needed" INTEGER NOT NULL DEFAULT 1;

-- History (the migration `history`): who got a task and gave it back, from here on; what was
-- carried over above is in the history of `tasks`, as `assignee_id`.
CREATE TRIGGER history AFTER INSERT OR UPDATE OR DELETE ON "task_people"
  FOR EACH ROW EXECUTE FUNCTION history_record();
