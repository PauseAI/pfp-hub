-- How-tos (the project ",create hub v2", Spec 14.1, 14.2; Simon's notes on v2 of 11-20): a step
-- has no resources and no button of its own, and its links stand in its how-to; a collab's task
-- has a how-to of its own. Whatever a step linked to stays on its page (prisma/switch.test.ts).

-- 1. What to read for a step stands at the end of its how-to, as its page showed it below.
UPDATE "steps" SET "body" = concat_ws(E'\n\n', NULLIF("body", ''), "resources")
WHERE "resources" <> '';

ALTER TABLE "steps" DROP COLUMN "resources";

-- 2. A button is Get started's alone (a link, a page of the hub, "Connect Discord"), and an
--    event keeps its link, which is its RSVP. Any other step's link moves to the end of its
--    how-to, worded as its button was ("Open house.gov").
UPDATE "steps" s SET
  "body" = concat_ws(
    E'\n\n',
    NULLIF(s."body", ''),
    '[' || replace(replace(replace(
      CASE
        WHEN s."action_label" <> '' THEN s."action_label"
        WHEN s."action_url" ~* '^https?://[^/?#]' THEN 'Open ' || regexp_replace(
          lower(substring(s."action_url" FROM '^[A-Za-z]+://(?:[^/?#@]*@)?([^/?#]+)')),
          '^www\.',
          ''
        )
        ELSE 'Open'
      END,
      '\', '\\'), '[', '\['), ']', '\]')
    || '](' || replace(replace(replace(s."action_url", ' ', '%20'), '(', '%28'), ')', '%29') || ')'
  ),
  "action_url" = NULL
FROM "groups" g
WHERE g."id" = s."group_id"
  AND g."enrolls" IS DISTINCT FROM 'everyone'
  AND NOT s."is_event"
  AND s."action_url" IS NOT NULL;

-- What a button says, and "Connect Discord", are Get started's too: an event's button is RSVP.
UPDATE "steps" s SET "action_label" = '', "connects_discord" = false
FROM "groups" g
WHERE g."id" = s."group_id"
  AND g."enrolls" IS DISTINCT FROM 'everyone'
  AND (s."action_label" <> '' OR s."connects_discord");

-- 3. A collab's task has its how-to, on its own page. Tasks are v2's: no row of the live hub
--    has one.
ALTER TABLE "tasks" ADD COLUMN "body" TEXT NOT NULL DEFAULT '';
