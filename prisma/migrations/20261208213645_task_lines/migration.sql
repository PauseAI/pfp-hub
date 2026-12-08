-- The hub's lines of a task for whom they mention (the vault's item "map the hub's triggers and
-- notifications as a flowchart", Decided changes, 1): given, taken off, claimed beside its
-- people, given back, its due day changed, removed, due the next day. Values only: nothing that
-- was there changes.
ALTER TYPE "hub_line" ADD VALUE 'given';
ALTER TYPE "hub_line" ADD VALUE 'taken_off';
ALTER TYPE "hub_line" ADD VALUE 'claimed';
ALTER TYPE "hub_line" ADD VALUE 'given_back';
ALTER TYPE "hub_line" ADD VALUE 'due_changed';
ALTER TYPE "hub_line" ADD VALUE 'removed';
ALTER TYPE "hub_line" ADD VALUE 'due_soon';
