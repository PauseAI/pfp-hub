-- Simon's answers of 2026-11-20 on the switch, part two (",create hub v2", Spec 11): whoever
-- answered the onboarding of before v2 needs no approval. They are `onboarded`: at their next
-- visit they complete their profile, read who will see what, and are in, a trial member.
-- Answered has whoever has any of its answers on their row: it asked about them and their
-- hours from the start, and why they care and what work they want from 2026-11-12 on.
-- Whoever a lead had accepted stays invited, and an admin a member. Not whoever has an
-- application to the hub on record: none exists at the switch, and on a database that was
-- v2 before this migration it leaves whoever applied, was rejected or was taken out as they are.
UPDATE "users" SET "standing" = 'onboarded'
WHERE "standing" = 'signed_up'
  AND (
    "about" IS NOT NULL
    OR "hours" IS NOT NULL
    OR "why_ai_risk" IS NOT NULL
    OR "wanted_work" IS NOT NULL
  )
  AND NOT EXISTS (
    SELECT 1 FROM "requests" r WHERE r."kind" = 'hub' AND r."user_id" = "users"."id"
  );
