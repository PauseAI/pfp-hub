-- The onboarding's two new questions (the project ",revamp streams on the hub", the task "add
-- two questions to the hub's onboarding"): why someone cares about AI risk, and what kind of
-- work they might want to do. Both optional: whoever answered the onboarding before keeps
-- having answered it.
ALTER TABLE "users" ADD COLUMN     "wanted_work" TEXT,
ADD COLUMN     "why_ai_risk" TEXT;
