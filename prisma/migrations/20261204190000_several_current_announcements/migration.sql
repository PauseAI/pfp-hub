-- Several announcements may be current at once (rule 16; Simon, 2026-12-04): current is now
-- "not taken down". Before, only the newest was current, and the ones before it were past
-- without being taken down: each of those is taken down when the next one was posted.
UPDATE "announcements" AS a
SET "taken_down_at" = (
  SELECT n."created_at" FROM "announcements" AS n WHERE n."id" > a."id" ORDER BY n."id" LIMIT 1
)
WHERE a."taken_down_at" IS NULL
  AND EXISTS (SELECT 1 FROM "announcements" AS n WHERE n."id" > a."id");
