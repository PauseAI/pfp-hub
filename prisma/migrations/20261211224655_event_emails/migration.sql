-- The email to a team's or a project's members when an event is added to it (2026-12-11,
-- Simon's ask; rule 72 of data/rules.ts): whether a person wants them. Nothing is sent of the
-- events there were: only an event that Save adds from now on is emailed.

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "event_emails" BOOLEAN NOT NULL DEFAULT true;
