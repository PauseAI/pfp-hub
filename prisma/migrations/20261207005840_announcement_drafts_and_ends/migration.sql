-- Announcements (rule 16; Simon, 2026-12-07). One may be a draft: not posted, read by admins
-- alone until one of them posts it. Every announcement there was had been posted as it was
-- written.
ALTER TABLE "announcements" ADD COLUMN "posted_at" TIMESTAMPTZ(3);
UPDATE "announcements" SET "posted_at" = "created_at";
ALTER TABLE "announcements" ALTER COLUMN "posted_at" SET DEFAULT CURRENT_TIMESTAMP;

-- Where one stands and when it ends are two things from now on: the bar below the top bar of
-- every page, or a line below the title of Projects, for as long as it is current; and its last
-- day, after which it is past, as one taken down is. Each stays where it stood today: a bar
-- whose last day is still to come stays the bar through that day, and one whose bar ended stays
-- a line on Projects until it is taken down. Today is the hub's day (lib/days.ts).
ALTER TABLE "announcements" ADD COLUMN "bar" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "show_until" DATE;
UPDATE "announcements"
SET "bar" = true, "show_until" = "bar_until"
WHERE "bar_until" >= (now() AT TIME ZONE 'America/Los_Angeles')::date;
ALTER TABLE "announcements" DROP COLUMN "bar_until";
