-- How a project is joined follows from whom it is shared with (Simon, the evening of
-- 2026-11-30; the vault's item "let people join quest projects with one click instead of
-- applying"): a team's project is joined through its team, with one click, and one shared with
-- only the people its creator invites with one click too; only a project listed for everyone
-- is joined by application, where whoever manages it picks that. So no team's project and no
-- unlisted one is joined by application any more (on production, the Comms team's two collabs
-- that were, with nobody waiting on either). An application that waits on one still waits,
-- for whoever manages it to decide in Manage, and keeps what it said. A project listed for
-- everyone keeps its way in.
UPDATE "groups" SET "by_application" = false
WHERE "kind" IN ('quest', 'collab')
  AND "by_application"
  AND ("team_id" IS NOT NULL OR NOT "listed");
