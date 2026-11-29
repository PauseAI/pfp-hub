-- History (2026-11-29; the vault's item "setup timestamps for everything", Spec 6 to 8): what
-- changed in the hub, and when. Until now a change overwrote what stood there and a removal
-- left nothing (leaving a team, giving a task back, undoing a step, applying again): only the
-- hourly dumps of 30 days said what had been. From here on the database itself writes a row
-- into "history" for every row that is added, changed or removed, as it stood before and
-- after. No code writes it, so no code forgets to. A new table and triggers: nothing that was
-- there changes.
CREATE TABLE "history" (
    "id" BIGSERIAL NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "txid" BIGINT NOT NULL DEFAULT txid_current(),
    "table_name" TEXT NOT NULL,
    "op" TEXT NOT NULL,
    "before" JSONB,
    "after" JSONB,

    CONSTRAINT "history_pkey" PRIMARY KEY ("id")
);

-- The trigger `history` of every table but those of signing in (below). Its arguments are the
-- columns it leaves out. An update that changes nothing of what it keeps is not recorded
-- (Prisma sets "updated_at" with every write). History never costs a change: what it cannot
-- record, it says in the database's log, and the change goes through.
CREATE FUNCTION history_record() RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  was jsonb;
  became jsonb;
BEGIN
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

-- Every table has the trigger, or stands in `UNRECORDED` of prisma/history.test.ts, which
-- fails for a new table that has neither. Not recorded: "sessions", "accounts",
-- "verifications" and "sign_in_links", which hold what signs somebody in and change with
-- every request.
--
-- A row is kept whole, with what people wrote in it: also what an application said that was
-- withdrawn since, a membership that somebody left, an answer as it stood before it was
-- changed (the privacy page says so). That is what a later look at who applied, who stayed
-- and who left needs, and a removal or a change leaves it nowhere else.
CREATE TRIGGER history AFTER INSERT OR UPDATE OR DELETE ON "users"
  FOR EACH ROW EXECUTE FUNCTION history_record();
CREATE TRIGGER history AFTER INSERT OR UPDATE OR DELETE ON "memberships"
  FOR EACH ROW EXECUTE FUNCTION history_record();
CREATE TRIGGER history AFTER INSERT OR UPDATE OR DELETE ON "managers"
  FOR EACH ROW EXECUTE FUNCTION history_record();
CREATE TRIGGER history AFTER INSERT OR UPDATE OR DELETE ON "roles"
  FOR EACH ROW EXECUTE FUNCTION history_record();
CREATE TRIGGER history AFTER INSERT OR UPDATE OR DELETE ON "role_holders"
  FOR EACH ROW EXECUTE FUNCTION history_record();
CREATE TRIGGER history AFTER INSERT OR UPDATE OR DELETE ON "step_progress"
  FOR EACH ROW EXECUTE FUNCTION history_record();
CREATE TRIGGER history AFTER INSERT OR UPDATE OR DELETE ON "requests"
  FOR EACH ROW EXECUTE FUNCTION history_record();
CREATE TRIGGER history AFTER INSERT OR UPDATE OR DELETE ON "feedback"
  FOR EACH ROW EXECUTE FUNCTION history_record();
CREATE TRIGGER history AFTER INSERT OR UPDATE OR DELETE ON "groups"
  FOR EACH ROW EXECUTE FUNCTION history_record();
CREATE TRIGGER history AFTER INSERT OR UPDATE OR DELETE ON "steps"
  FOR EACH ROW EXECUTE FUNCTION history_record();
CREATE TRIGGER history AFTER INSERT OR UPDATE OR DELETE ON "tasks"
  FOR EACH ROW EXECUTE FUNCTION history_record();
CREATE TRIGGER history AFTER INSERT OR UPDATE OR DELETE ON "task_steps"
  FOR EACH ROW EXECUTE FUNCTION history_record();
CREATE TRIGGER history AFTER INSERT OR UPDATE OR DELETE ON "resource_sections"
  FOR EACH ROW EXECUTE FUNCTION history_record();
CREATE TRIGGER history AFTER INSERT OR UPDATE OR DELETE ON "resources"
  FOR EACH ROW EXECUTE FUNCTION history_record();
CREATE TRIGGER history AFTER INSERT OR UPDATE OR DELETE ON "announcements"
  FOR EACH ROW EXECUTE FUNCTION history_record();
-- Only a secret stays out, which is no history: a direct link's token. The test fails for a
-- column whose name says it holds one until its trigger leaves it out like this.
CREATE TRIGGER history AFTER INSERT OR UPDATE OR DELETE ON "direct_links"
  FOR EACH ROW EXECUTE FUNCTION history_record('token');

-- Forgetting people: every row of history that names one of them goes, their own and those
-- of what they led, created, decided or had as a task. Unlike the trigger above it fails
-- aloud: whoever cannot be forgotten here is not deleted.
CREATE FUNCTION history_forget(people text[]) RETURNS void
LANGUAGE sql
SET search_path = public
AS $$
  DELETE FROM history
  WHERE EXISTS (SELECT FROM jsonb_each_text(before) WHERE value = ANY (people))
     OR EXISTS (SELECT FROM jsonb_each_text(after) WHERE value = ANY (people));
$$;

-- A person who is deleted is forgotten by the database itself, whatever deletes them (the
-- hub, `npm run delete-person`, a hand in Railway's tables). It waits for the end of the
-- transaction, as a deferred constraint trigger does: what the deletion takes with it (the
-- cascades) is written into history only after every other trigger of "users" has run.
CREATE FUNCTION history_forget_deleted() RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  PERFORM history_forget(ARRAY[OLD.id]);
  RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER history_forget AFTER DELETE ON "users"
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION history_forget_deleted();
