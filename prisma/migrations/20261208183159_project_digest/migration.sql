-- The email of the hub's new projects (2026-12-08, the vault's item "send a weekly digest of new
-- hub projects"; rule 69 of data/rules.ts): how often each person wants it ("project_digest"; none
-- is the default, data/digests.ts), the emails its loop claims and sends ("project_digests", the
-- loop's own rows, of which history keeps nothing: prisma/history.test.ts, UNRECORDED), and when a
-- project was last listed for everyone ("listed_at"), which the database notes as it notes
-- "shown_at". A project listed now got that from history, which holds every change since
-- 2026-11-29; one listed before has none, and is new to nobody.

-- CreateEnum
CREATE TYPE "digest" AS ENUM ('weekly', 'monthly', 'never');

-- AlterTable
ALTER TABLE "groups" ADD COLUMN     "listed_at" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "project_digest" "digest";

-- CreateTable
CREATE TABLE "project_digests" (
    "user_id" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "since" TIMESTAMPTZ(3) NOT NULL,
    "until" TIMESTAMPTZ(3) NOT NULL,
    "tried_at" TIMESTAMPTZ(3),
    "tries" INTEGER NOT NULL DEFAULT 0,
    "attempt" INTEGER NOT NULL DEFAULT 1,
    "refused" BOOLEAN NOT NULL DEFAULT false,
    "next_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "done_at" TIMESTAMPTZ(3),
    "outcome" "email_outcome",

    CONSTRAINT "project_digests_pkey" PRIMARY KEY ("user_id","day")
);

-- CreateIndex
CREATE INDEX "project_digests_done_at_next_at_idx" ON "project_digests"("done_at", "next_at");

-- AddForeignKey
ALTER TABLE "project_digests" ADD CONSTRAINT "project_digests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- When a project is listed for everyone, as it is added or later (an admin's Accept of a request
-- to list it, or the list switch in its Manage): the moment from which the email counts it new.
CREATE FUNCTION group_listed() RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.listed AND (TG_OP = 'INSERT' OR NOT OLD.listed) THEN
    NEW.listed_at := now();
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER listed_at BEFORE INSERT OR UPDATE OF listed ON "groups"
  FOR EACH ROW EXECUTE FUNCTION group_listed();

UPDATE "groups" g SET "listed_at" = (
  SELECT max(h."at") FROM "history" h
  WHERE h."table_name" = 'groups' AND h."after"->>'id' = g."id"
    AND (h."after"->>'listed')::boolean
    AND (h."before" IS NULL OR NOT (h."before"->>'listed')::boolean)
)
WHERE g."listed";
