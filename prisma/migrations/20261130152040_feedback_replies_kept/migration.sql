-- Replies to feedback by email, kept (2026-11-30; the vault's item "let admins reply to feedback
-- by email from the hub", Spec 7): each reply an admin sends is a row of its own, with its text
-- as it went, who sent it and when, so that Feedback shows what was sent. Until now the feedback
-- held who replied last and when, without the text ("replied_at", "replied_by_id", of the
-- migration `feedback_replies` of the same day). A row's id is its form's key, so that a form
-- sent twice is one reply (app/feedback/reply/actions.ts).
-- CreateTable
CREATE TABLE "feedback_replies" (
    "id" TEXT NOT NULL,
    "feedback_id" TEXT NOT NULL,
    "author_id" TEXT,
    "text" TEXT,
    "sent_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "feedback_replies_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "feedback_replies_feedback_id_sent_at_idx" ON "feedback_replies"("feedback_id", "sent_at");

-- AddForeignKey
ALTER TABLE "feedback_replies" ADD CONSTRAINT "feedback_replies_feedback_id_fkey" FOREIGN KEY ("feedback_id") REFERENCES "feedback"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback_replies" ADD CONSTRAINT "feedback_replies_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- History (the migration `history`): the table, whole, as every table of what people wrote is.
CREATE TRIGGER history AFTER INSERT OR UPDATE OR DELETE ON "feedback_replies"
  FOR EACH ROW EXECUTE FUNCTION history_record();

-- The replies sent so far move over: who replied last and when, each without a text, which
-- nothing kept. Then the two columns go.
INSERT INTO "feedback_replies" ("id", "feedback_id", "author_id", "sent_at")
SELECT gen_random_uuid()::text, "id", "replied_by_id", "replied_at"
FROM "feedback"
WHERE "replied_at" IS NOT NULL;

-- DropForeignKey
ALTER TABLE "feedback" DROP CONSTRAINT "feedback_replied_by_id_fkey";

-- AlterTable
ALTER TABLE "feedback" DROP COLUMN "replied_at",
DROP COLUMN "replied_by_id";

-- Forgetting a deleted person (the migrations `history`, `dms_and_reads` and
-- `mentions_reactions_cards`): every row that names them, their DMs whole, whom their messages
-- mentioned; and now also what an admin replied to their feedback by email, which was written
-- to them and goes with their feedback, but names only the feedback. The admin's name on a
-- reply to somebody else goes with the admin, as every row that names them does.
CREATE OR REPLACE FUNCTION history_forget_deleted() RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  forgotten text[] := ARRAY[OLD.id];
  written text[];
  sent text[];
BEGIN
  SELECT forgotten || coalesce(array_agg(DISTINCT dm), '{}') INTO forgotten FROM (
    SELECT coalesce(after, before)->>'id' AS dm FROM history
    WHERE table_name = 'conversations'
      AND OLD.id IN (coalesce(after, before)->>'first_id', coalesce(after, before)->>'second_id')
  ) dms;
  SELECT forgotten || coalesce(array_agg(DISTINCT message), '{}') INTO forgotten FROM (
    SELECT coalesce(after, before)->>'id' AS message FROM history
    WHERE table_name = 'messages'
      AND coalesce(after, before)->>'conversation_id' = ANY (forgotten)
  ) written;
  SELECT coalesce(array_agg(DISTINCT message), '{}') INTO written FROM (
    SELECT coalesce(after, before)->>'id' AS message FROM history
    WHERE table_name = 'messages'
      AND OLD.id IN (after->>'author_id', before->>'author_id')
  ) theirs;
  DELETE FROM history
  WHERE table_name = 'mentions' AND coalesce(after, before)->>'message_id' = ANY (written);
  SELECT coalesce(array_agg(DISTINCT feedback), '{}') INTO sent FROM (
    SELECT coalesce(after, before)->>'id' AS feedback FROM history
    WHERE table_name = 'feedback'
      AND OLD.id IN (after->>'user_id', before->>'user_id')
  ) theirs;
  DELETE FROM history
  WHERE table_name = 'feedback_replies' AND coalesce(after, before)->>'feedback_id' = ANY (sent);
  PERFORM history_forget(forgotten);
  RETURN NULL;
END;
$$;
