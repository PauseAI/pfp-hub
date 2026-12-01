-- The email to a team's members when a project is created as the team's (2026-12-01, Matilda's
-- ask in the vault's item "email members about new projects in the teams and groups they are
-- part of"; rule 65 of data/rules.ts): whether a project's was sent, once ever, and whether a
-- person wants them. Every project that is a team's already emails nobody: it is marked as sent.

-- AlterTable
ALTER TABLE "groups" ADD COLUMN     "team_emailed" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "project_emails" BOOLEAN NOT NULL DEFAULT true;

UPDATE "groups" SET "team_emailed" = true WHERE "team_id" IS NOT NULL;
