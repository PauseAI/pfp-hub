-- The weekly email lists the local circles that started near its reader, and no projects (Simon,
-- 2026-12-08, the vault's item "send a weekly email of new local circles near each member"; rule
-- 69 of data/rules.ts). So the hub no longer notes when a project is listed ("listed_at", which
-- only that email read), the loop's rows are named for what they are ("circle_digests"; the
-- admins' rows of that day stay, and count as theirs), and the setting is yes or no
-- ("circle_emails"; none, as by default: yes, but no for whoever unsubscribed from the
-- newsletter), from what the admins set: never stays no, weekly and monthly are yes.

DROP TRIGGER "listed_at" ON "groups";
DROP FUNCTION group_listed();
ALTER TABLE "groups" DROP COLUMN "listed_at";

ALTER TABLE "project_digests" RENAME TO "circle_digests";
ALTER TABLE "circle_digests" RENAME CONSTRAINT "project_digests_pkey" TO "circle_digests_pkey";
ALTER TABLE "circle_digests" RENAME CONSTRAINT "project_digests_user_id_fkey" TO "circle_digests_user_id_fkey";
ALTER INDEX "project_digests_done_at_next_at_idx" RENAME TO "circle_digests_done_at_next_at_idx";

ALTER TABLE "users" ADD COLUMN "circle_emails" BOOLEAN;
UPDATE "users" SET "circle_emails" = ("project_digest" <> 'never') WHERE "project_digest" IS NOT NULL;
ALTER TABLE "users" DROP COLUMN "project_digest";
DROP TYPE "digest";
