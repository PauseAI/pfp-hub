-- Every task in one format (2026-12-10; Simon on the vault's item "consider revamping projects
-- so it's not project level quest vs collab but task level", round 2): a task for everyone has
-- a task's due date and steps, each member's ticks their own (`task_step_ticks`), and what a
-- quest's step had goes: its minutes, its button, whose link moves into its how-to, its report
-- question with the reports (none in production), and its event, which becomes an event of its
-- project (`events`). The done marks of every task that stays a task stay.

-- A project's or a team's events (Spec 10 there), with the history of every change.
CREATE TABLE "events" (
    "id" TEXT NOT NULL,
    "group_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "day" DATE,
    "time" TEXT NOT NULL DEFAULT '',
    "link" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "events_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "events_group_id_day_idx" ON "events"("group_id", "day");
ALTER TABLE "events" ADD CONSTRAINT "events_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE TRIGGER history AFTER INSERT OR UPDATE OR DELETE ON "events"
  FOR EACH ROW EXECUTE FUNCTION history_record();

-- Each task for everyone that was an event is its project's event, of the same id, title and
-- day, its link to RSVP its link (an address of the web alone). Its done marks, that one had
-- RSVPed, and a workshop's recording go with the task: an event has neither.
INSERT INTO "events" ("id", "group_id", "title", "day", "link")
SELECT "id", "group_id", "title", "day",
  CASE WHEN "action_url" ~ '^https?://' THEN "action_url" END
FROM "tasks"
WHERE "everyone" AND "is_event";
DELETE FROM "tasks" WHERE "everyone" AND "is_event";

-- A button's link stands at the end of its task's how-to, as its button said it, unless the
-- how-to has that link already (Spec 8 there).
UPDATE "tasks" t
SET "body" = CASE
  WHEN btrim(t."body", E' \t\r\n') = '' THEN l."line"
  ELSE regexp_replace(t."body", '\s+$', '') || E'\n\n' || l."line"
END
FROM (
  SELECT "id",
    '[' || CASE
      WHEN "action_label" <> '' THEN "action_label"
      WHEN "action_url" ~ '^https?://' THEN 'Open ' || regexp_replace("action_url", '^https?://(www\.)?([^/?#]+).*$', '\2')
      ELSE 'Open'
    END || '](' || "action_url" || ')' AS "line"
  FROM "tasks"
  WHERE "everyone" AND "action_url" IS NOT NULL AND NOT "connects_discord"
    AND strpos("body", rtrim("action_url", '/')) = 0
) l
WHERE t."id" = l."id";

-- A task that "Connect Discord" did was done for whoever had connected: it stays done for them.
INSERT INTO "task_progress" ("user_id", "task_id")
SELECT u."id", t."id"
FROM "tasks" t
JOIN "groups" g ON g."id" = t."group_id"
CROSS JOIN "users" u
WHERE t."everyone" AND t."connects_discord" AND u."discord_user_id" IS NOT NULL
  AND (g."enrolls" = 'everyone' OR EXISTS (
    SELECT 1 FROM "memberships" m
    WHERE m."group_id" = g."id" AND m."user_id" = u."id" AND m."status" = 'member'
  ))
ON CONFLICT DO NOTHING;

-- What a quest's step had that a task has not.
ALTER TABLE "task_progress" DROP COLUMN "report";
ALTER TABLE "tasks" DROP COLUMN "action_label",
DROP COLUMN "action_url",
DROP COLUMN "connects_discord",
DROP COLUMN "day",
DROP COLUMN "is_event",
DROP COLUMN "minutes",
DROP COLUMN "recording_url",
DROP COLUMN "report_question";

-- A member's own ticks on the steps of a task for everyone (Spec 9 there), with their history.
CREATE TABLE "task_step_ticks" (
    "step_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "task_step_ticks_pkey" PRIMARY KEY ("step_id","user_id")
);
CREATE INDEX "task_step_ticks_user_id_idx" ON "task_step_ticks"("user_id");
ALTER TABLE "task_step_ticks" ADD CONSTRAINT "task_step_ticks_step_id_fkey" FOREIGN KEY ("step_id") REFERENCES "task_steps"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "task_step_ticks" ADD CONSTRAINT "task_step_ticks_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE TRIGGER history AFTER INSERT OR UPDATE OR DELETE ON "task_step_ticks"
  FOR EACH ROW EXECUTE FUNCTION history_record();
