-- A role may be open to more people while others hold it (the vault's item "let several people
-- share a role of a hub team"): a box in its form, unticked for every role that was there.
ALTER TABLE "roles" ADD COLUMN "several" BOOLEAN NOT NULL DEFAULT false;
