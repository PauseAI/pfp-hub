-- A quest is joined with one click, as Matilda asked and Simon decided (2026-11-30; the vault's
-- item "let people join quest projects with one click instead of applying"): every quest that
-- was joined by application, the streams of before v2, is joined so from now on. Whoever still
-- waits on an application to one is its member from now on, without a decision; what they wrote
-- stays, and Manage shows it. A quest keeps its lead. A collab, a team and the vacancy keep
-- their way in, and a new project is joined as its creator picks ("Anyone can join" unless they
-- pick "By application").
UPDATE "memberships" m SET "status" = 'member'
FROM "groups" g
WHERE g."id" = m."group_id"
  AND g."kind" = 'quest'
  AND m."status" = 'pending';

UPDATE "groups" SET "by_application" = false WHERE "kind" = 'quest';
