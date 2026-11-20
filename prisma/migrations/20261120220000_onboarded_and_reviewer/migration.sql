-- Simon's answers of 2026-11-20 on the switch (the project ",publish hub v2"; ",create hub
-- v2", Spec 11 and 19), part one: what the schema takes for them. Part two, the next
-- migration, uses the new standing: Postgres lets a new value of an enum be used only once
-- the transaction that added it is committed.

-- 1. A standing for whoever answered the onboarding of before v2 (Spec 11): they complete
--    their profile and are in, without approval.
ALTER TYPE "standing" ADD VALUE 'onboarded' BEFORE 'invited';

-- 2. Who is emailed about what waits for the core team (Spec 19): the admins marked so, and
--    while none is marked, every admin. At the switch that is the one reviewer the team has
--    named, Felix: found by his first name among the admins, so that no address stands here.
--    On a database without such an admin nobody is marked.
ALTER TABLE "users" ADD COLUMN     "reviewer" BOOLEAN NOT NULL DEFAULT false;

UPDATE "users" SET "reviewer" = true
WHERE "is_admin" AND split_part("name", ' ', 1) = 'Felix';
