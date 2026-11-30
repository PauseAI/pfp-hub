-- AlterTable
ALTER TABLE "feedback" ADD COLUMN     "replied_at" TIMESTAMPTZ(3),
ADD COLUMN     "replied_by_id" TEXT;

-- AddForeignKey
ALTER TABLE "feedback" ADD CONSTRAINT "feedback_replied_by_id_fkey" FOREIGN KEY ("replied_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

