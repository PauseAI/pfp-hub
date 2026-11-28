-- An established local group is joined with one click, as a forming one is: a team member at
-- once (2026-11-28; the vault's project ",get protest project template live on the hub", Spec
-- 13). Whoever waits on an application to one is a team member from now on, without a
-- decision. A national team, a project and the vacancy keep their applications.
UPDATE "memberships" m SET "status" = 'member', "trial" = false
FROM "groups" g
WHERE g."id" = m."group_id"
  AND g."kind" = 'local_group'
  AND m."status" = 'pending';

UPDATE "groups" SET "by_application" = false WHERE "kind" = 'local_group';
