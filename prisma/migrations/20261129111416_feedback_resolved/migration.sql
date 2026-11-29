-- Admins mark feedback resolved, and open it again (rule 18; 2026-11-29). A new column, empty on
-- all feedback there is: it all stands open, and nothing that was there changes.
ALTER TABLE "feedback" ADD COLUMN "resolved_at" TIMESTAMPTZ(3);
