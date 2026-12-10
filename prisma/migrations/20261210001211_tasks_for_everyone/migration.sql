-- One kind of project, whose items are tasks (2026-12-10; Simon on the vault's item "consider
-- revamping projects so it's not project level quest vs collab but task level"): a quest's
-- step becomes a task for everyone, which nobody claims and each member marks done for
-- themselves, and a quest and a collab both become a project. Nothing is lost: each step is a
-- task of the same id, place, texts and event, its done marks with their reports are the
-- task's, and a quest's page keeps its addresses (a step's number is its task's).

-- What a step had that a task had not.
ALTER TABLE "tasks" ADD COLUMN "everyone" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "minutes" INTEGER,
ADD COLUMN "action_url" TEXT,
ADD COLUMN "action_label" TEXT NOT NULL DEFAULT '',
ADD COLUMN "connects_discord" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "is_event" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "day" DATE,
ADD COLUMN "recording_url" TEXT,
ADD COLUMN "report_question" TEXT NOT NULL DEFAULT '';

-- A task is for one person, for several, or for everyone: never for several and everyone.
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_one_way" CHECK (NOT ("several" AND "everyone"));

-- Each step a task for everyone, after the tasks its project has, if any (a quest had none).
INSERT INTO "tasks" (
  "id", "group_id", "position", "title", "body", "everyone", "minutes", "action_url",
  "action_label", "connects_discord", "is_event", "day", "recording_url", "report_question"
)
SELECT s."id", s."group_id",
  s."position" + coalesce((SELECT max(t."position") FROM "tasks" t WHERE t."group_id" = s."group_id"), 0),
  s."title", s."body", true, s."minutes", s."action_url", s."action_label",
  s."connects_discord", s."is_event", s."day", s."recording_url", s."report_question"
FROM "steps" s;

-- The done marks: the table, its rows and its trigger `history` stay, named for tasks.
ALTER TABLE "step_progress" DROP CONSTRAINT "step_progress_step_id_fkey";
ALTER TABLE "step_progress" RENAME TO "task_progress";
ALTER TABLE "task_progress" RENAME COLUMN "step_id" TO "task_id";
ALTER TABLE "task_progress" RENAME CONSTRAINT "step_progress_pkey" TO "task_progress_pkey";
ALTER TABLE "task_progress" RENAME CONSTRAINT "step_progress_user_id_fkey" TO "task_progress_user_id_fkey";
ALTER TABLE "task_progress" ADD CONSTRAINT "task_progress_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

DROP TABLE "steps";

-- How a project is joined once it is listed, as its creator picked it as they asked for that
-- (Spec 5 of the item): until now a collab was joined by application and a quest with one
-- click. A request that waits keeps what its project's kind would have given it.
ALTER TABLE "requests" ADD COLUMN "by_application" BOOLEAN NOT NULL DEFAULT false;
UPDATE "requests" r SET "by_application" = true
FROM "groups" g
WHERE r."group_id" = g."id" AND r."kind" = 'listing' AND g."kind" = 'collab';

-- A quest and a collab are a project.
CREATE TYPE "group_kind_new" AS ENUM ('project', 'local_community', 'local_group', 'national_team', 'vacancy');
ALTER TABLE "groups" ALTER COLUMN "kind" TYPE "group_kind_new" USING (
  CASE WHEN "kind"::text IN ('quest', 'collab') THEN 'project' ELSE "kind"::text END
)::"group_kind_new";
ALTER TYPE "group_kind" RENAME TO "group_kind_old";
ALTER TYPE "group_kind_new" RENAME TO "group_kind";
DROP TYPE "group_kind_old";
