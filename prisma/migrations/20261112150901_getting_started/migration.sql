-- Quick actions becomes Getting started: the one thing everyone signed in is in, without joining
-- (the project ",revamp streams on the hub", Spec 1). The one group of the old kind keeps its row,
-- its steps and everyone's progress on them.
ALTER TYPE "group_kind" RENAME VALUE 'quick_actions' TO 'getting_started';

-- A stream anybody joins with one click, without applying: what the box "People can join without
-- applying" adds. None exists yet.
ALTER TYPE "group_kind" ADD VALUE 'open_stream';

-- Nobody is in Getting started by a membership: the rows of those who joined Quick actions go.
DELETE FROM "memberships"
WHERE "group_id" IN (SELECT "id" FROM "groups" WHERE "kind" = 'getting_started');

-- A step that is an event on Luma (Spec 5).
ALTER TABLE "steps" ADD COLUMN "is_event" BOOLEAN NOT NULL DEFAULT false;
