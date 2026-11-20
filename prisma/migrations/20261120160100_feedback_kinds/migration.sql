-- CreateEnum
CREATE TYPE "feedback_kind" AS ENUM ('question', 'problem', 'other');

-- AlterTable
ALTER TABLE "feedback" ADD COLUMN     "kind" "feedback_kind";

