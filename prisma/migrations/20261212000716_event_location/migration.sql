-- Where an event is, one line (2026-12-12, Simon's ask; rule 71 of data/rules.ts): "Foley
-- Square, NYC", "Online, Zoom link in our Discord". The events there were say none.

-- AlterTable
ALTER TABLE "events" ADD COLUMN     "location" TEXT NOT NULL DEFAULT '';

