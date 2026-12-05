-- The quest that came with a local community (`communities`, added by `hub_v2`) becomes a
-- hidden template, a quest with its name and steps (production's had none, and nobody in
-- it), and the value goes: a local circle created from now on gets a project of its own made
-- from each template that admins show and tick on Advanced (rule 67; the vault's item "give
-- every new local circle a starter project on local organizing", 2026-12-04). Its texts,
-- which nobody but admins reads now, become a note to them, where they are still what the
-- switch or the core team left (README, Limits, 4: production's description was a line for
-- volunteers, "Check back here in a few days.").
BEGIN;

UPDATE "groups"
SET
  "enrolls" = NULL,
  "template" = true,
  "hidden" = true,
  "description" = CASE
    WHEN "description" IN (
      '',
      'We''re putting together guides and resources for local organizing. Check back here in a few days.'
    )
    THEN 'TODO: write this quest, the starter project of every new local circle: this text, which each copy gets, and its steps. Then untick “Hide from volunteers” in its Manage, and tick it on Advanced, under “Default templates for new local circles”.'
    ELSE "description"
  END,
  "template_line" = CASE
    WHEN "template_line" = '' THEN 'TODO: the starter project of every new local circle.'
    ELSE "template_line"
  END
WHERE "enrolls" = 'communities';

CREATE TYPE "enrolls_new" AS ENUM ('everyone');
ALTER TABLE "groups" ALTER COLUMN "enrolls" TYPE "enrolls_new" USING ("enrolls"::text::"enrolls_new");
ALTER TYPE "enrolls" RENAME TO "enrolls_old";
ALTER TYPE "enrolls_new" RENAME TO "enrolls";
DROP TYPE "public"."enrolls_old";

-- Which templates a new local circle gets (rule 67): none until admins tick one.
ALTER TABLE "groups" ADD COLUMN "for_new_circles" BOOLEAN NOT NULL DEFAULT false;

COMMIT;
