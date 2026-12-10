-- Files in messages (rule 70; the vault's item "let people send files in the hub's messages",
-- Simon's go of 2026-12-09). A file's bytes are in the file store (B2's bucket of its own:
-- lib/file-store.ts), its row here: uploaded as soon as it is picked, without a message until
-- that is sent. No history trigger on either table (UNRECORDED in prisma/history.test.ts):
-- history keeps a deleted message's text, but no file.

-- CreateTable
CREATE TABLE "message_files" (
    "id" TEXT NOT NULL,
    "message_id" TEXT,
    "uploader_id" TEXT,
    "name" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "type" TEXT,
    "width" INTEGER,
    "height" INTEGER,
    "ref" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "message_files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "file_deletions" (
    "id" TEXT NOT NULL,
    "ref" TEXT NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "file_deletions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "message_files_message_id_idx" ON "message_files"("message_id");

-- CreateIndex
CREATE INDEX "message_files_uploader_id_created_at_idx" ON "message_files"("uploader_id", "created_at");

-- AddForeignKey
ALTER TABLE "message_files" ADD CONSTRAINT "message_files_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "message_files" ADD CONSTRAINT "message_files_uploader_id_fkey" FOREIGN KEY ("uploader_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Whatever deletes a file's row (its message, the message's conversation or channel, the sweep
-- of files never sent, an account) leaves its bytes to be deleted in the store, which the hub
-- does after it (data/files.ts, `dropStored`).
CREATE FUNCTION file_deleted() RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  INSERT INTO file_deletions (id, ref) VALUES (OLD.id, OLD.ref) ON CONFLICT (id) DO NOTHING;
  RETURN NULL;
END;
$$;

CREATE TRIGGER file_deleted AFTER DELETE ON "message_files"
  FOR EACH ROW EXECUTE FUNCTION file_deleted();

-- A deleted account's files that it never sent go with it; those it sent stay with their
-- messages, which stay under "Deleted account" (the foreign key sets their uploader to none).
CREATE FUNCTION files_of_deleted_account() RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  DELETE FROM message_files WHERE uploader_id = OLD.id AND message_id IS NULL;
  RETURN OLD;
END;
$$;

CREATE TRIGGER files_of_deleted_account BEFORE DELETE ON "users"
  FOR EACH ROW EXECUTE FUNCTION files_of_deleted_account();
