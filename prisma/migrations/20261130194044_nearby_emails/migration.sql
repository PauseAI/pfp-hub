-- The email to the hub's members within 50 miles when an admin makes a local group established
-- (2026-11-30, Simon's word in the vault's item "alert members when a local group starts near
-- them"; rule 64 of data/rules.ts): whether a group's was sent, once ever, and whether a person
-- wants them. Every local group established before this alerts nobody: it is marked as sent.

-- AlterTable
ALTER TABLE "groups" ADD COLUMN     "nearby_emailed" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "local_group_emails" BOOLEAN NOT NULL DEFAULT true;

UPDATE "groups" SET "nearby_emailed" = true WHERE "kind" = 'local_group';
