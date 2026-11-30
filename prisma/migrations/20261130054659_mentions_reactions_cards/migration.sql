-- Mentions, reactions, editing and deleting, and a DM's card (2026-11-30; the vault's project
-- ",implement messaging in the hub", its Spec 2.5, 4.3, 9, 10 and 27). A message of a channel
-- mentions people of the channel ("mentions"), fixed when it is sent, and `@channel` from whoever
-- manages its group ("at_channel"); people react to a message with an emoji ("reactions"); its
-- author changes its text ("edited_at"); a DM's message may carry what it was begun from: a team
-- or project asked about, or the feedback an admin answers ("about_group_id",
-- "about_feedback_id"). No row that was there loses anything: columns are added, with defaults.

-- AlterTable
ALTER TABLE "messages" ADD COLUMN     "about_feedback_id" TEXT,
ADD COLUMN     "about_group_id" TEXT,
ADD COLUMN     "at_channel" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "edited_at" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "mentions" (
    "message_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,

    CONSTRAINT "mentions_pkey" PRIMARY KEY ("message_id","user_id")
);

-- CreateTable
CREATE TABLE "reactions" (
    "message_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "emoji" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reactions_pkey" PRIMARY KEY ("message_id","user_id","emoji")
);

-- CreateIndex
CREATE INDEX "mentions_user_id_idx" ON "mentions"("user_id");

-- CreateIndex
CREATE INDEX "reactions_user_id_idx" ON "reactions"("user_id");

-- CreateIndex
CREATE INDEX "messages_about_group_id_idx" ON "messages"("about_group_id");

-- CreateIndex
CREATE INDEX "messages_about_feedback_id_idx" ON "messages"("about_feedback_id");

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_about_group_id_fkey" FOREIGN KEY ("about_group_id") REFERENCES "groups"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_about_feedback_id_fkey" FOREIGN KEY ("about_feedback_id") REFERENCES "feedback"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mentions" ADD CONSTRAINT "mentions_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mentions" ADD CONSTRAINT "mentions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reactions" ADD CONSTRAINT "reactions_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reactions" ADD CONSTRAINT "reactions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- History (the migration `history`; Spec 27): what people wrote and set is recorded, a mention
-- and a reaction too.
CREATE TRIGGER history AFTER INSERT OR UPDATE OR DELETE ON "mentions"
  FOR EACH ROW EXECUTE FUNCTION history_record();
CREATE TRIGGER history AFTER INSERT OR UPDATE OR DELETE ON "reactions"
  FOR EACH ROW EXECUTE FUNCTION history_record();

-- What somebody wrote goes with their account (Spec 6), but a message that somebody else
-- answered in its thread stays, as "Message deleted", without its text or their name, and its
-- replies with it (Spec 2.5), as the migration `threads_and_lines` had it; now without whom it
-- mentioned, its `@channel`, its reactions and its mark of an edit too, as a message that its
-- author deletes leaves it (data/messages.ts, `deleteMessage`).
CREATE OR REPLACE FUNCTION messaging_keep_answered() RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  kept text[];
BEGIN
  WITH answered AS (
    UPDATE messages m SET author_id = NULL, text = '', at_channel = false, edited_at = NULL
    WHERE m.author_id = OLD.id AND m.thread_id IS NULL
      AND EXISTS (
        SELECT FROM messages r WHERE r.thread_id = m.id AND r.author_id IS DISTINCT FROM OLD.id
      )
    RETURNING m.id
  )
  SELECT coalesce(array_agg(id), '{}') INTO kept FROM answered;
  DELETE FROM mentions WHERE message_id = ANY (kept);
  DELETE FROM reactions WHERE message_id = ANY (kept);
  RETURN OLD;
END;
$$;

-- Forgetting a deleted person (the migrations `history` and `dms_and_reads`): every row that
-- names them, their DMs whole with all that was written in them, reactions among it; and now
-- also whom their messages in channels mentioned, which is part of what they wrote, but names
-- only the message. Somebody else's reply to one of their messages, and a reaction to it, stay
-- that person's: they go with that person.
CREATE OR REPLACE FUNCTION history_forget_deleted() RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  forgotten text[] := ARRAY[OLD.id];
  written text[];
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
  PERFORM history_forget(forgotten);
  RETURN NULL;
END;
$$;
