-- A local circle is named "<town> circle", and "<town> for a Pause" is a local group's name
-- (2026-12-01, Simon's word in the vault's item `local group naming, and forming vs established
-- groups`; lib/teams.ts, `communityName` and `localGroupName`): the circles that stand take it,
-- from "<town> for a Pause" (their name from 2026-11-28) and "People for a Pause <town>" (before).
-- Any other name stays. No local group changes.
UPDATE "groups"
SET "name" = left("name", length("name") - length(' for a Pause')) || ' circle'
WHERE "kind" = 'local_community' AND "name" LIKE '% for a Pause';

UPDATE "groups"
SET "name" = substr("name", length('People for a Pause ') + 1) || ' circle'
WHERE "kind" = 'local_community' AND "name" LIKE 'People for a Pause %';
