-- AlterTable
ALTER TABLE "groups" ADD COLUMN     "questions" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "memberships" ADD COLUMN     "application_answers" JSONB NOT NULL DEFAULT '[]';

