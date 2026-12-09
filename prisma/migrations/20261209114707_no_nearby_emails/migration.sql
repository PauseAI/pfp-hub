-- The email of a local group established near a member is gone (Simon, 2026-12-09, the vault's
-- item "list hub members nearby on local groups too, for members only, and drop the email of a
-- new local group": its members write to the hub members near it by hand instead, rule 69 of
-- data/rules.ts): whether a group's was sent ("nearby_emailed") and whether a person wanted them
-- ("local_group_emails") go with it. The migration that made them stays, as merged migrations do.

-- AlterTable
ALTER TABLE "groups" DROP COLUMN "nearby_emailed";

-- AlterTable
ALTER TABLE "users" DROP COLUMN "local_group_emails";

