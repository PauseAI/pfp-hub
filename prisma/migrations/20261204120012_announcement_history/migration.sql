-- Announcements, one after the other (2026-12-04; the vault's item `add an editable message box
-- and a next-event reminder to the hub home page`, Simon's word of that day): what the core team
-- tells everyone in the hub stands on Projects below the title until the next one, or until an
-- admin takes it down, and below the top bar of every page through a day an admin may set; it
-- may have instructions, on a page of its own, and be a task that whoever is in the hub marks
-- done. All of them are kept, the past ones on a page of their own. Until now there was one row,
-- at id 1, which was the bar alone: a text, a link, the last day it showed, gone once taken down.
--
-- That row stays, the first of them: its text the title, its link its instructions (a page shows
-- an address alone as a link), its last day the bar's, the time it was last saved the time it was
-- posted. One whose last day has passed was taken down as that day ended, by the hub's day
-- (Pacific time, lib/days.ts): a past announcement, which Projects does not bring back.
ALTER TABLE "announcements" RENAME COLUMN "text" TO "title";
ALTER TABLE "announcements" RENAME COLUMN "last_day" TO "bar_until";
ALTER TABLE "announcements" ALTER COLUMN "bar_until" DROP NOT NULL,
ADD COLUMN     "body" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "is_task" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "taken_down_at" TIMESTAMPTZ(3);

UPDATE "announcements" SET
  "body" = coalesce("url", ''),
  "created_at" = "updated_at",
  "taken_down_at" = CASE
    WHEN "bar_until" < (CURRENT_TIMESTAMP AT TIME ZONE 'America/Los_Angeles')::date
    THEN ("bar_until" + 1)::timestamp AT TIME ZONE 'America/Los_Angeles'
  END;

ALTER TABLE "announcements" DROP COLUMN "url";

-- Each new one takes the next number, after the row that stands: its page's address.
CREATE SEQUENCE announcements_id_seq;
ALTER TABLE "announcements" ALTER COLUMN "id" SET DEFAULT nextval('announcements_id_seq');
ALTER SEQUENCE announcements_id_seq OWNED BY "announcements"."id";
SELECT setval('announcements_id_seq', coalesce(max("id"), 0) + 1, false) FROM "announcements";

-- Who marked one that is a task done: their own mark, which goes with them.
CREATE TABLE "announcement_done" (
    "user_id" TEXT NOT NULL,
    "announcement_id" INTEGER NOT NULL,
    "done_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "announcement_done_pkey" PRIMARY KEY ("user_id","announcement_id")
);

CREATE INDEX "announcement_done_announcement_id_idx" ON "announcement_done"("announcement_id");

ALTER TABLE "announcement_done" ADD CONSTRAINT "announcement_done_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "announcement_done" ADD CONSTRAINT "announcement_done_announcement_id_fkey" FOREIGN KEY ("announcement_id") REFERENCES "announcements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- History (the migration `history`): a mark made and undone, as a step's.
CREATE TRIGGER history AFTER INSERT OR UPDATE OR DELETE ON "announcement_done"
  FOR EACH ROW EXECUTE FUNCTION history_record();
