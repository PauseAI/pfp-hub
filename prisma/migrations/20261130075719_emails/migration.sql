-- The emails of messaging (2026-11-30; the vault's project ",implement messaging in the hub", its
-- Spec 11, 16 to 20 and 26): what each person is emailed of a conversation, where they chose it
-- ("email_settings"); the emails that the loop claims and sends ("message_emails"), the messages
-- each holds, each once per person ("emailed"), and the loop's mark of each person
-- ("email_states"); the key of the links that change a setting without signing in
-- ("email_link_key"); and the hub's line that a task's due day passed ("overdue", with the day:
-- one per task and due day). No row that was there changes: types, a column with no value and
-- tables are added.

-- CreateEnum
CREATE TYPE "email_line" AS ENUM ('mentions', 'rest');

-- CreateEnum
CREATE TYPE "email_frequency" AS ENUM ('soon', 'daily', 'never');

-- CreateEnum
CREATE TYPE "email_outcome" AS ENUM ('sent', 'empty', 'given_up');

-- AlterEnum
ALTER TYPE "hub_line" ADD VALUE 'overdue';

-- AlterTable
ALTER TABLE "messages" ADD COLUMN     "day" DATE;

-- CreateTable
CREATE TABLE "email_settings" (
    "user_id" TEXT NOT NULL,
    "conversation_id" TEXT NOT NULL,
    "line" "email_line" NOT NULL,
    "frequency" "email_frequency" NOT NULL,
    "set_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "email_settings_pkey" PRIMARY KEY ("user_id","conversation_id","line")
);

-- CreateTable
CREATE TABLE "message_emails" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "kind" "email_frequency" NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "tried_at" TIMESTAMPTZ(3),
    "tries" INTEGER NOT NULL DEFAULT 0,
    "attempt" INTEGER NOT NULL DEFAULT 1,
    "refused" BOOLEAN NOT NULL DEFAULT false,
    "next_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "done_at" TIMESTAMPTZ(3),
    "outcome" "email_outcome",

    CONSTRAINT "message_emails_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "emailed" (
    "user_id" TEXT NOT NULL,
    "message_id" TEXT NOT NULL,
    "email_id" TEXT,
    "line" "email_line" NOT NULL,

    CONSTRAINT "emailed_pkey" PRIMARY KEY ("user_id","message_id")
);

-- CreateTable
CREATE TABLE "email_states" (
    "user_id" TEXT NOT NULL,
    "soon_at" TIMESTAMPTZ(3),
    "morning_on" DATE,

    CONSTRAINT "email_states_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "email_link_key" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "secret" TEXT NOT NULL,

    CONSTRAINT "email_link_key_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "email_settings_conversation_id_idx" ON "email_settings"("conversation_id");

-- CreateIndex
CREATE INDEX "message_emails_done_at_next_at_idx" ON "message_emails"("done_at", "next_at");

-- CreateIndex
CREATE INDEX "message_emails_user_id_kind_created_at_idx" ON "message_emails"("user_id", "kind", "created_at");

-- CreateIndex
CREATE INDEX "emailed_message_id_idx" ON "emailed"("message_id");

-- CreateIndex
CREATE INDEX "emailed_email_id_idx" ON "emailed"("email_id");

-- CreateIndex
CREATE UNIQUE INDEX "messages_task_id_line_day_key" ON "messages"("task_id", "line", "day");

-- AddForeignKey
ALTER TABLE "email_settings" ADD CONSTRAINT "email_settings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_settings" ADD CONSTRAINT "email_settings_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "message_emails" ADD CONSTRAINT "message_emails_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "emailed" ADD CONSTRAINT "emailed_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "emailed" ADD CONSTRAINT "emailed_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "emailed" ADD CONSTRAINT "emailed_email_id_fkey" FOREIGN KEY ("email_id") REFERENCES "message_emails"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_states" ADD CONSTRAINT "email_states_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- History (the migration `history`; Spec 27): what people set in messaging is recorded, as what
-- they wrote is. The loop's rows and the key are not (prisma/history.test.ts, UNRECORDED).
CREATE TRIGGER history AFTER INSERT OR UPDATE OR DELETE ON "email_settings"
  FOR EACH ROW EXECUTE FUNCTION history_record();

-- Deleting a person (Spec 6) takes the hub's lines about them; but the line that a task of theirs
-- is past its day, where it begins a thread that somebody else answered, stays, without their
-- name, as "Message deleted" stays of a message of theirs (Spec 2.5): its replies are other
-- people's. Otherwise as the migration `mentions_reactions_cards` had it.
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
  UPDATE messages m SET person_id = NULL
  WHERE m.person_id = OLD.id AND m.line = 'overdue' AND m.thread_id IS NULL
    AND EXISTS (
      SELECT FROM messages r WHERE r.thread_id = m.id AND r.author_id IS DISTINCT FROM OLD.id
    );
  RETURN OLD;
END;
$$;
