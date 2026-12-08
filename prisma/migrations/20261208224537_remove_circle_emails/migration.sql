-- The weekly email of new local circles near each member is gone (Simon, 2026-12-08, the vault's
-- item "send a weekly email of new local circles near each member"): its loop's rows
-- ("circle_digests", which history never recorded) and each person's setting of it ("circle_emails")
-- go with it. The migrations that made them stay, as merged migrations do.

-- DropForeignKey
ALTER TABLE "circle_digests" DROP CONSTRAINT "circle_digests_user_id_fkey";

-- AlterTable
ALTER TABLE "users" DROP COLUMN "circle_emails";

-- DropTable
DROP TABLE "circle_digests";

