-- A stream's round (the project ",revamp streams on the hub", Spec 3): its first day, its last
-- day, and the last day it takes applications. All three empty: as before, it takes applications
-- and never ends, which is what every group that exists keeps.
ALTER TABLE "groups" ADD COLUMN     "apply_by" DATE,
ADD COLUMN     "first_day" DATE,
ADD COLUMN     "last_day" DATE;
