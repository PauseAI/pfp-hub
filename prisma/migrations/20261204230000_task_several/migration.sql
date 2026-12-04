-- A box to tick, not a number to type (2026-12-04; Simon on the vault's item "let several people
-- claim one hub task and replace Open with a Claim button"): several people can claim a task,
-- or one. Ticked where it needed more than one person, or has more than one.

-- AlterTable
ALTER TABLE "tasks" ADD COLUMN "several" BOOLEAN NOT NULL DEFAULT false;

UPDATE "tasks" t SET "several" = true
WHERE t."people_needed" > 1
  OR (SELECT count(*) FROM "task_people" p WHERE p."task_id" = t."id") > 1;

ALTER TABLE "tasks" DROP COLUMN "people_needed";

-- The hub's line that a task's due day passed names all its people, as mentions (M 11): each
-- line of before named its one person in `person_id`, which becomes a mention too.
INSERT INTO "mentions" ("message_id", "user_id")
SELECT "id", "person_id" FROM "messages" WHERE "line" = 'overdue' AND "person_id" IS NOT NULL
ON CONFLICT DO NOTHING;
