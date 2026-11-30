-- The application asks how somebody heard about us (Simon, 2026-11-30; the vault's item "add how
-- did you hear about us after signup"): the options they picked, keys of `HEARD_FROM` in
-- lib/profile.ts, as `interests` holds its keys, and the line below "Other". New columns, empty
-- on every person there is: nothing that was there changes.
ALTER TABLE "users" ADD COLUMN     "heard_from" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "heard_from_other" TEXT;
