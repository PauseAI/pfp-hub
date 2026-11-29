-- Who resolved a feedback (rule 18; 2026-11-29): the admin, until it is opened again or their
-- account is deleted. A new column, empty on all feedback there is: what was resolved before
-- names nobody, and nothing that was there changes.
ALTER TABLE "feedback" ADD COLUMN "resolved_by_id" TEXT;

ALTER TABLE "feedback" ADD CONSTRAINT "feedback_resolved_by_id_fkey" FOREIGN KEY ("resolved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
