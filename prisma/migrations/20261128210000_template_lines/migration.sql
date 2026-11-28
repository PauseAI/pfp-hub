-- A template has a line of its own on what it is for, on its card in Resources, which a copy
-- does not get (2026-11-28; the vault's project ",get protest project template live on the
-- hub", Spec 14.1). A new column, empty on every group there is: nothing that was there changes.
ALTER TABLE "groups" ADD COLUMN "template_line" TEXT NOT NULL DEFAULT '';
