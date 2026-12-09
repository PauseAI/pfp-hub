-- The application offers "Web search" among how somebody heard about us, and asks below it what
-- they searched for, which may stay empty (the vault's item "add a web search option and a line
-- of encouragement to How did you hear about us"). A new column, empty on every person there
-- is: nothing that was there changes.
ALTER TABLE "users" ADD COLUMN     "heard_from_search" TEXT;
