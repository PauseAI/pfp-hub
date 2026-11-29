-- Simon, 2026-11-29: whoever answered the onboarding of before v2 and wrote something decent
-- is in the hub, without coming back first. On production the core team let in all who were
-- still `onboarded` that day, and deleted one test account, so nobody stood there any more;
-- the standing goes, and with it the way in that served it (rule 50: `/join`'s "Complete your
-- profile"). Whoever is still `onboarded` on another database (the switch test's fixture) is
-- let in first, as `enterHub` lets in (data/hub.ts): a trial member from now, their
-- application to the hub, if any, gone. Their profile asks for what it lacks above Projects.

BEGIN;

DELETE FROM "requests"
WHERE "kind" = 'hub'
  AND "user_id" IN (SELECT "id" FROM "users" WHERE "standing" = 'onboarded');

UPDATE "users" SET "standing" = 'trial', "accepted_at" = now()
WHERE "standing" = 'onboarded';

-- AlterEnum
CREATE TYPE "standing_new" AS ENUM ('signed_up', 'invited', 'applied', 'trial', 'member');
ALTER TABLE "users" ALTER COLUMN "standing" DROP DEFAULT;
ALTER TABLE "users" ALTER COLUMN "standing" TYPE "standing_new" USING ("standing"::text::"standing_new");
ALTER TYPE "standing" RENAME TO "standing_old";
ALTER TYPE "standing_new" RENAME TO "standing";
DROP TYPE "standing_old";
ALTER TABLE "users" ALTER COLUMN "standing" SET DEFAULT 'signed_up';

COMMIT;
