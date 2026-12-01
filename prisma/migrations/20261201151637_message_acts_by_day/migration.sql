-- What a person did in messaging, which its limits now count by the day too (2026-12-01; the vault's
-- project ",implement messaging in the hub", its Spec 14, rewritten that day): how many characters
-- each act wrote, a message's or an edit's new text, so that the day's characters are counted as
-- its acts are. Its rows stay a day, where they stayed a minute. No row that was there changes but
-- for the column it gains, 0 for each: they are a minute old at most, and wrote what the day's limit
-- of characters then counts as nothing.

-- AlterTable
ALTER TABLE "message_acts" ADD COLUMN     "characters" INTEGER NOT NULL DEFAULT 0;
