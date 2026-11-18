-- Hub v2 (the project ",create hub v2", Spec 11–13): today's database taken over in place.
-- One migration, so that a database is either the hub of before or v2, never between the two.
-- Every account, answer, membership, application and done mark stays (test/switch.test.ts
-- holds this and every later migration against a database filled as main's code fills it).

CREATE TYPE "standing" AS ENUM ('signed_up', 'invited', 'applied', 'trial', 'member');
CREATE TYPE "enrolls" AS ENUM ('everyone', 'communities');
CREATE TYPE "ending" AS ENUM ('done', 'cancelled');
CREATE TYPE "request_kind" AS ENUM ('hub', 'member', 'listing', 'local_group');
CREATE TYPE "request_status" AS ENUM ('pending', 'accepted', 'rejected');

-- 1. Who is in the hub (Spec 6, 11). The application's answers are the profile: what the
--    onboarding asked stays where it is, and "What kind of work might you want to do?"
--    ("wanted_work") is the application's "Something else" from here on.
ALTER TABLE "users" ADD COLUMN     "standing" "standing" NOT NULL DEFAULT 'signed_up',
ADD COLUMN     "accepted_at" TIMESTAMPTZ(3),
ADD COLUMN     "direct_link_id" TEXT,
ADD COLUMN     "interests" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "experience" TEXT,
ADD COLUMN     "been_to_event" BOOLEAN,
ADD COLUMN     "which_event" TEXT,
ADD COLUMN     "last_active_on" DATE;

-- Admins are members.
UPDATE "users" SET "standing" = 'member', "accepted_at" = CURRENT_TIMESTAMP WHERE "is_admin";

-- Whoever a lead accepted into a stream or a local group, or leads one, counts as invited:
-- one button lets them in. A stream without application and a vacancy vetted nobody.
-- Everyone else stays signed up, and applies.
UPDATE "users" SET "standing" = 'invited'
WHERE NOT "is_admin"
  AND (
    EXISTS (
      SELECT 1 FROM "memberships" m JOIN "groups" g ON g."id" = m."group_id"
      WHERE m."user_id" = "users"."id" AND m."status" = 'member'
        AND g."kind" IN ('stream', 'local_group')
    )
    OR EXISTS (
      SELECT 1 FROM "groups" g
      WHERE g."lead_id" = "users"."id" AND g."kind" IN ('stream', 'local_group')
    )
  );

-- 2. What today's groups become (Spec 12, 13).
ALTER TABLE "groups" ADD COLUMN     "by_application" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "enrolls" "enrolls",
ADD COLUMN     "team_id" TEXT,
ADD COLUMN     "creator_id" TEXT,
ADD COLUMN     "listed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "recommended" INTEGER,
ADD COLUMN     "template" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "ended" "ending";

-- A stream is a quest, listed for everyone, joined with one click or by application as
-- before. Its days go: one that has ended, in the hub's day (Pacific), is a past project,
-- and every other one takes people again. Getting started is the quest everyone is in.
UPDATE "groups" SET
  "by_application" = "kind" IN ('stream', 'local_group', 'vacancy'),
  "listed" = "kind" IN ('stream', 'open_stream', 'getting_started'),
  "enrolls" = CASE WHEN "kind" = 'getting_started' THEN 'everyone'::"enrolls" END,
  "ended" = CASE
    WHEN "kind" IN ('stream', 'open_stream')
      AND "last_day" < (CURRENT_TIMESTAMP AT TIME ZONE 'America/Los_Angeles')::date
    THEN 'done'::"ending"
  END;

UPDATE "groups" SET "name" = 'Get started'
WHERE "kind" = 'getting_started' AND "name" = 'Getting started';

-- A team has neither a meeting line nor a Luma link: a local group's stand first in its
-- resources from here on, which its members read, as they alone read the two until now.
UPDATE "groups" SET "resources" = concat_ws(
  E'\n\n',
  CASE WHEN "meeting_line" <> '' THEN 'Next meeting: ' || "meeting_line" END,
  NULLIF("luma_url", ''),
  NULLIF("resources", '')
)
WHERE "meeting_line" <> '' OR NULLIF("luma_url", '') IS NOT NULL;

-- "Start a local group" is the application behind "Apply to lead a local group". The other
-- vacancies stay, hidden, until the admins have decided what waits in them.
UPDATE "groups" SET "hidden" = true
WHERE "kind" = 'vacancy' AND "slug" <> 'start-a-local-group';

CREATE TYPE "group_kind_new" AS ENUM ('quest', 'collab', 'local_community', 'local_group', 'national_team', 'vacancy');
ALTER TABLE "groups" ALTER COLUMN "kind" TYPE "group_kind_new" USING (
  CASE "kind"::text
    WHEN 'stream' THEN 'quest'
    WHEN 'open_stream' THEN 'quest'
    WHEN 'getting_started' THEN 'quest'
    ELSE "kind"::text
  END::"group_kind_new"
);
DROP TYPE "group_kind";
ALTER TYPE "group_kind_new" RENAME TO "group_kind";

ALTER TABLE "groups" DROP COLUMN "apply_by",
DROP COLUMN "first_day",
DROP COLUMN "last_day",
DROP COLUMN "luma_url",
DROP COLUMN "meeting_line";

-- The quest that comes with a local community: one, created without steps, which shows once
-- it has some. Its address is local-organizing, or the next free one after it.
INSERT INTO "groups" ("id", "kind", "name", "slug", "enrolls", "updated_at")
SELECT
  gen_random_uuid()::text,
  'quest',
  'Getting started with local organizing',
  (
    SELECT 'local-organizing' || "suffix"
    FROM (
      SELECT '' AS "suffix", 1 AS "n"
      UNION ALL
      SELECT '-' || "n", "n" FROM generate_series(2, 1000) AS "n"
    ) AS "addresses"
    WHERE NOT EXISTS (
      SELECT 1 FROM "groups" WHERE "slug" = 'local-organizing' || "suffix"
    )
    ORDER BY "n"
    LIMIT 1
  ),
  'communities',
  CURRENT_TIMESTAMP;

-- 3. What v2 adds, empty: a team's trial members, a step's resources, report and recording,
--    a collab's tasks, the requests, the direct links, the Resources page.
ALTER TABLE "memberships" ADD COLUMN     "trial" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "sign_in_links" ADD COLUMN     "direct_link_id" TEXT;

ALTER TABLE "step_progress" ADD COLUMN     "report" TEXT;

ALTER TABLE "steps" ADD COLUMN     "resources" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "action_label" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "connects_discord" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "recording_url" TEXT,
ADD COLUMN     "report_question" TEXT NOT NULL DEFAULT '';

CREATE TABLE "tasks" (
    "id" TEXT NOT NULL,
    "group_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "assignee_id" TEXT,
    "done" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tasks_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "requests" (
    "id" TEXT NOT NULL,
    "kind" "request_kind" NOT NULL,
    "user_id" TEXT,
    "group_id" TEXT,
    "sender_id" TEXT,
    "lead_id" TEXT,
    "text" TEXT,
    "status" "request_status" NOT NULL DEFAULT 'pending',
    "decided_at" TIMESTAMPTZ(3),
    "decided_by_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "requests_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "direct_links" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "group_id" TEXT,
    "last_day" DATE NOT NULL,
    "ended_at" TIMESTAMPTZ(3),
    "created_by_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "direct_links_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "resources_page" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "text" TEXT NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "resources_page_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "tasks_group_id_position_idx" ON "tasks"("group_id", "position");

CREATE INDEX "requests_status_idx" ON "requests"("status");

CREATE UNIQUE INDEX "requests_kind_user_id_key" ON "requests"("kind", "user_id");

CREATE UNIQUE INDEX "requests_kind_group_id_key" ON "requests"("kind", "group_id");

CREATE UNIQUE INDEX "direct_links_token_key" ON "direct_links"("token");

CREATE INDEX "groups_team_id_idx" ON "groups"("team_id");

ALTER TABLE "users" ADD CONSTRAINT "users_direct_link_id_fkey" FOREIGN KEY ("direct_link_id") REFERENCES "direct_links"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "sign_in_links" ADD CONSTRAINT "sign_in_links_direct_link_id_fkey" FOREIGN KEY ("direct_link_id") REFERENCES "direct_links"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "groups" ADD CONSTRAINT "groups_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "groups" ADD CONSTRAINT "groups_creator_id_fkey" FOREIGN KEY ("creator_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "tasks" ADD CONSTRAINT "tasks_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "tasks" ADD CONSTRAINT "tasks_assignee_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "requests" ADD CONSTRAINT "requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "requests" ADD CONSTRAINT "requests_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "requests" ADD CONSTRAINT "requests_sender_id_fkey" FOREIGN KEY ("sender_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "requests" ADD CONSTRAINT "requests_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "requests" ADD CONSTRAINT "requests_decided_by_id_fkey" FOREIGN KEY ("decided_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "direct_links" ADD CONSTRAINT "direct_links_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "groups"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "direct_links" ADD CONSTRAINT "direct_links_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
