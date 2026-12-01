-- A deleted account's messages stay (2026-12-01; the vault's project ",implement messaging in the
-- hub", Spec 6 as Simon answered its checkpoint: "messages stay. account says "deleted
-- account""). Until now whoever deleted their account took along what they wrote, and their DMs
-- whole, the other person's half too; a message of theirs that somebody else had answered in its
-- thread stayed as "Message deleted", without its words. From here on what they wrote in channels
-- and in DMs stays where it stands, with its words, without their name: the message keeps no
-- author, and a page shows it under "Deleted account". A DM stays for the other person, who reads
-- it and writes there no more, until they are deleted too. Everything else of theirs goes as
-- before: their reactions, the mentions of them, how far they read, what they set, the hub's
-- lines about them, and every row of history that names them. No row that is there changes.

-- DropForeignKey
ALTER TABLE "conversations" DROP CONSTRAINT "conversations_first_id_fkey";

-- DropForeignKey
ALTER TABLE "conversations" DROP CONSTRAINT "conversations_second_id_fkey";

-- DropForeignKey
ALTER TABLE "messages" DROP CONSTRAINT "messages_author_id_fkey";

-- AddForeignKey
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_first_id_fkey" FOREIGN KEY ("first_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_second_id_fkey" FOREIGN KEY ("second_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- What the deletion of an account does in Messages besides the foreign keys, before they act:
-- a DM whose other person deleted their account before goes whole, as nobody is left to read or
-- delete it; and the hub's line that a task of theirs is past its day, where it begins a thread
-- that somebody else answered, stays without their name, as the migration `emails` had it. The
-- trigger `keep_answered`, which made "Message deleted" of a message of theirs that somebody had
-- answered and took their other messages along, goes with this.
DROP TRIGGER keep_answered ON "users";
DROP FUNCTION messaging_keep_answered();

CREATE FUNCTION messaging_deleted_account() RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  DELETE FROM conversations
  WHERE group_id IS NULL
    AND ((first_id = OLD.id AND second_id IS NULL) OR (second_id = OLD.id AND first_id IS NULL));
  UPDATE messages m SET person_id = NULL
  WHERE m.person_id = OLD.id AND m.line = 'overdue' AND m.thread_id IS NULL
    AND EXISTS (
      SELECT FROM messages r WHERE r.thread_id = m.id AND r.author_id IS DISTINCT FROM OLD.id
    );
  RETURN OLD;
END;
$$;

CREATE TRIGGER deleted_account BEFORE DELETE ON "users"
  FOR EACH ROW EXECUTE FUNCTION messaging_deleted_account();

-- History keeps what somebody wrote until their account is deleted (Spec 27): every row of it
-- that names them goes then (`history_forget`), and with it what their messages said before an
-- edit and what they deleted, whose rows name their author. What stands of their messages loses
-- their name, which is a change whose row names them too. A message that has no author and is
-- no line of the hub's (a deleted account's, or "Message deleted") is recorded no more, so that
-- nothing of what a deleted account wrote stays in history when it is taken out later (by a
-- command, or with its channel or its thread), where no deletion could forget it. Otherwise as
-- the migration `history` had it.
CREATE OR REPLACE FUNCTION history_record() RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  was jsonb;
  became jsonb;
BEGIN
  IF TG_TABLE_NAME = 'messages' AND TG_OP <> 'INSERT' THEN
    IF OLD.author_id IS NULL AND OLD.line IS NULL THEN
      RETURN NULL;
    END IF;
  END IF;
  IF TG_OP <> 'INSERT' THEN
    was := to_jsonb(OLD) - coalesce(TG_ARGV, '{}');
  END IF;
  IF TG_OP <> 'DELETE' THEN
    became := to_jsonb(NEW) - coalesce(TG_ARGV, '{}');
  END IF;
  IF TG_OP = 'UPDATE' AND was - 'updated_at' = became - 'updated_at' THEN
    RETURN NULL;
  END IF;
  INSERT INTO history (table_name, op, before, after) VALUES (TG_TABLE_NAME, TG_OP, was, became);
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'history: % on "%" was not recorded: %', TG_OP, TG_TABLE_NAME, SQLERRM;
  RETURN NULL;
END;
$$;

-- Forgetting a deleted person (the migrations `history`, `mentions_reactions_cards` and
-- `feedback_replies_kept`): every row that names them, whom their messages mentioned, and what an
-- admin replied to their feedback by email. Their DMs are no longer forgotten whole: the other
-- person's half stays theirs, in history too, until they are deleted; a DM that goes whole
-- (above) names whoever is deleted with it.
CREATE OR REPLACE FUNCTION history_forget_deleted() RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  written text[];
  sent text[];
BEGIN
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
  PERFORM history_forget(ARRAY[OLD.id]);
  RETURN NULL;
END;
$$;
