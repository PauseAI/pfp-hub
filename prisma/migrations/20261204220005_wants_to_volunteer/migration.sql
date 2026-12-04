-- Whether the website's signup form had "I want to volunteer" ticked (the vault's item "keep the
-- signup form's volunteer box in the hub"): null for everyone who signed up before, as nothing asked.

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "wants_to_volunteer" BOOLEAN;
