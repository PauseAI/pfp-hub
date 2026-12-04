-- AlterTable
ALTER TABLE "users" ADD COLUMN     "agreement_name" TEXT,
ADD COLUMN     "agreement_signed_at" TIMESTAMPTZ(3),
ADD COLUMN     "agreement_version" INTEGER;

