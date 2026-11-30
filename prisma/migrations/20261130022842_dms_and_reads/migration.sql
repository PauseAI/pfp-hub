-- Direct messages and what is unread (2026-11-30; the vault's project ",implement messaging in
-- the hub", its Spec 5, 6, 7 and 12). A conversation is now a team's or a project's channel, as
-- before, or a DM between two people, the one whose id sorts first in "first_id": it goes with
-- either of them, the other's half too (Spec 6). How far a person has read a conversation is a
-- row of "read_marks". And the moment from which a conversation counts for somebody (Spec 7),
-- before which all of it counts as read for them, is read off what the database notes here: when
-- a membership became a member's ("member_since"), when a group was last shown again after it
-- was hidden ("shown_at"), and when messaging's switch came to give somebody messaging
-- ("messaging_from", with "messaging_switch", where the switch stood at the last start), beside
-- "accepted_at". No row that was there loses anything: columns are added, and "group_id" may be
-- empty, as a DM's is.

-- AlterTable
ALTER TABLE "conversations" ADD COLUMN     "first_id" TEXT,
ADD COLUMN     "second_id" TEXT,
ALTER COLUMN "group_id" DROP NOT NULL;

-- AlterTable
ALTER TABLE "groups" ADD COLUMN     "shown_at" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "memberships" ADD COLUMN     "member_since" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "messaging_from" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "read_marks" (
    "user_id" TEXT NOT NULL,
    "conversation_id" TEXT NOT NULL,
    "up_to" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "read_marks_pkey" PRIMARY KEY ("user_id","conversation_id")
);

-- CreateTable
CREATE TABLE "messaging_switch" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "position" TEXT NOT NULL,
    "named" TEXT[],
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "messaging_switch_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "read_marks_conversation_id_idx" ON "read_marks"("conversation_id");

-- CreateIndex
CREATE INDEX "conversations_second_id_idx" ON "conversations"("second_id");

-- CreateIndex
CREATE UNIQUE INDEX "conversations_first_id_second_id_key" ON "conversations"("first_id", "second_id");

-- AddForeignKey
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_first_id_fkey" FOREIGN KEY ("first_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_second_id_fkey" FOREIGN KEY ("second_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "read_marks" ADD CONSTRAINT "read_marks_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "read_marks" ADD CONSTRAINT "read_marks_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Since when each member is one, of the memberships there are: from their acceptance, else from
-- the row's making. History is left out of it: a column that the migration fills is nothing
-- that somebody did.
ALTER TABLE "memberships" DISABLE TRIGGER history;
UPDATE "memberships" SET "member_since" = coalesce("decided_at", "created_at")
WHERE "status" = 'member';
ALTER TABLE "memberships" ENABLE TRIGGER history;

-- From here on the database notes it itself, whatever makes somebody a member (a membership
-- begins in eight places: the head of data/memberships.ts): a row made as a member's, from its
-- making; one that becomes a member's, from that moment; a row that is no member's has none.
-- Whoever leaves and comes back has a row made anew. A time that the statement gives is kept
-- (the seed's, a test's).
CREATE FUNCTION member_since() RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.status <> 'member' THEN
    NEW.member_since := NULL;
  ELSIF TG_OP = 'INSERT' THEN
    NEW.member_since := coalesce(NEW.member_since, NEW.created_at);
  ELSIF OLD.status <> 'member' THEN
    NEW.member_since := coalesce(NEW.member_since, now());
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER member_since BEFORE INSERT OR UPDATE ON "memberships"
  FOR EACH ROW EXECUTE FUNCTION member_since();

-- When a group is shown again after it was hidden (Hide in its Admin): what was written in its
-- channel while it was hidden, which only whoever manages it read, counts as read for its
-- members (Spec 4).
CREATE FUNCTION group_shown() RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF OLD.hidden AND NOT NEW.hidden THEN
    NEW.shown_at := now();
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER shown_at BEFORE UPDATE OF hidden ON "groups"
  FOR EACH ROW EXECUTE FUNCTION group_shown();

-- History (the migration `history`; Spec 27): where the switch stood is kept as every table is.
-- "read_marks" is not: a write with every message somebody reads, with no words in it
-- (prisma/history.test.ts, UNRECORDED).
CREATE TRIGGER history AFTER INSERT OR UPDATE OR DELETE ON "messaging_switch"
  FOR EACH ROW EXECUTE FUNCTION history_record();

-- A DM goes whole with either of its two people, the other one's half too (Spec 6), also from
-- history. What the other wrote there names the conversation and not the person who is
-- deleted: so whoever is deleted is forgotten with their DMs and every message in them, by the
-- ids history has of those (a reaction to a message, an item to come, names the message).
CREATE OR REPLACE FUNCTION history_forget_deleted() RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  forgotten text[] := ARRAY[OLD.id];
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
  PERFORM history_forget(forgotten);
  RETURN NULL;
END;
$$;
