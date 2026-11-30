-- Threads, a task's discussion and the hub's own lines (2026-11-30; the vault's project
-- ",implement messaging in the hub", its Spec 2.5, 6, 8, 11 and 12). A message of a channel may
-- answer another one, the first of its thread ("thread_id"), and may be sent to the channel too
-- ("also_in_channel"); the first message of a thread may be a task's discussion ("task_id"), one
-- per task, which stays as a plain thread once the task is removed. The hub writes lines of its
-- own, messages without an author ("line", and whom it names: "person_id"). How far somebody has
-- read a thread is a row of "thread_reads", as "read_marks" is of a conversation. No row that was
-- there loses anything: columns are added, and "author_id" may be empty.

-- CreateEnum
CREATE TYPE "hub_line" AS ENUM ('joined', 'done');

-- AlterTable
ALTER TABLE "messages" ADD COLUMN     "also_in_channel" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "line" "hub_line",
ADD COLUMN     "person_id" TEXT,
ADD COLUMN     "task_id" TEXT,
ADD COLUMN     "thread_id" TEXT,
ALTER COLUMN "author_id" DROP NOT NULL;

-- CreateTable
CREATE TABLE "thread_reads" (
    "user_id" TEXT NOT NULL,
    "thread_id" TEXT NOT NULL,
    "up_to" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "thread_reads_pkey" PRIMARY KEY ("user_id","thread_id")
);

-- CreateIndex
CREATE INDEX "thread_reads_thread_id_idx" ON "thread_reads"("thread_id");

-- CreateIndex
CREATE INDEX "messages_thread_id_created_at_idx" ON "messages"("thread_id", "created_at");

-- CreateIndex
CREATE INDEX "messages_task_id_idx" ON "messages"("task_id");

-- CreateIndex
CREATE INDEX "messages_person_id_idx" ON "messages"("person_id");

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_thread_id_fkey" FOREIGN KEY ("thread_id") REFERENCES "messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "thread_reads" ADD CONSTRAINT "thread_reads_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "thread_reads" ADD CONSTRAINT "thread_reads_thread_id_fkey" FOREIGN KEY ("thread_id") REFERENCES "messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- The hub's line that somebody joined (Spec 11), written by the database itself whatever makes
-- somebody a member (a membership begins in eight places and more: the head of
-- data/memberships.ts), as "member_since" is noted, at the same moment. One each time somebody
-- becomes a member: a row made as a member's, or one that becomes a member's; none where they
-- were one already (a trial team member made a team member), none for whoever is not in the hub,
-- none in what has no channel (Spec 4: a vacancy, a quest nobody joins, a template) or in a
-- project that has ended, and none for whoever messaging's switch gives none (Spec 34), as it
-- stood at the hub's last start ("messaging_switch": `noteSwitch` in data/messages.ts). This is
-- `hasMessaging` of data/rules.ts, written again: data/messages.test.ts holds the two together.
CREATE FUNCTION messaging_joined() RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  channel text;
BEGIN
  IF NEW.status <> 'member' OR (TG_OP = 'UPDATE' AND OLD.status = 'member') THEN
    RETURN NULL;
  END IF;
  IF NOT EXISTS (
    SELECT FROM groups g
    WHERE g.id = NEW.group_id AND g.kind <> 'vacancy' AND g.enrolls IS NULL
      AND NOT g.template AND g.ended IS NULL
  ) OR NOT EXISTS (
    SELECT FROM users u JOIN messaging_switch s ON s.id = 1
    WHERE u.id = NEW.user_id AND u.standing IN ('trial', 'member')
      AND (s.position = 'everyone'
        OR (s.position = 'some' AND (u.is_admin OR u.email = ANY (s.named))))
  ) THEN
    RETURN NULL;
  END IF;
  INSERT INTO conversations (id, group_id) VALUES (gen_random_uuid()::text, NEW.group_id)
    ON CONFLICT (group_id) DO NOTHING;
  SELECT id INTO channel FROM conversations WHERE group_id = NEW.group_id;
  INSERT INTO messages (id, conversation_id, text, created_at, line, person_id)
    VALUES (gen_random_uuid()::text, channel, '', coalesce(NEW.member_since, now()), 'joined',
      NEW.user_id);
  RETURN NULL;
END;
$$;

CREATE TRIGGER joined AFTER INSERT OR UPDATE OF status ON "memberships"
  FOR EACH ROW EXECUTE FUNCTION messaging_joined();

-- What somebody wrote goes with their account (Spec 6), but a message that somebody else
-- answered in its thread stays, as "Message deleted", without its text or their name, and its
-- replies with it (Spec 2.5): before the cascades take the rest. History forgets what it said
-- with every row that names them (`history_forget`, at the end of the deletion's transaction).
CREATE FUNCTION messaging_keep_answered() RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  UPDATE messages m SET author_id = NULL, text = ''
  WHERE m.author_id = OLD.id AND m.thread_id IS NULL
    AND EXISTS (
      SELECT FROM messages r WHERE r.thread_id = m.id AND r.author_id IS DISTINCT FROM OLD.id
    );
  RETURN OLD;
END;
$$;

CREATE TRIGGER keep_answered BEFORE DELETE ON "users"
  FOR EACH ROW EXECUTE FUNCTION messaging_keep_answered();

-- History (the migration `history`; Spec 27): "messages" has it already, with what the new
-- columns hold. "thread_reads" not: a write with every reply somebody reads, with no words in
-- it (prisma/history.test.ts, UNRECORDED), as "read_marks".
