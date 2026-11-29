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
-- Of a person it keeps where they stand and what they did, never what they wrote: not their
-- name, address, ZIP code, Discord name or answers, not what an application, a report or
-- their feedback says, so that changing or deleting any of these leaves no copy here (the
-- privacy page: withdrawing an application or leaving deletes what it said). It does keep
-- their Discord account's id: connecting Discord is a step of Get started that writes no
-- other row. `RECORDED` in the test names what is kept of these tables, and fails for a new
-- column until it is named there or left out here.
CREATE TRIGGER history AFTER INSERT OR UPDATE OR DELETE ON "users"
  FOR EACH ROW EXECUTE FUNCTION history_record(
    'email', 'name', 'image', 'zip', 'state', 'about', 'why_ai_risk', 'interests', 'wanted_work',
    'experience', 'hours', 'been_to_event', 'which_event', 'discord_name'
  );
CREATE TRIGGER history AFTER INSERT OR UPDATE OR DELETE ON "memberships"
  FOR EACH ROW EXECUTE FUNCTION history_record('application_text', 'application_answers');
CREATE TRIGGER history AFTER INSERT OR UPDATE OR DELETE ON "step_progress"
  FOR EACH ROW EXECUTE FUNCTION history_record('report');
CREATE TRIGGER history AFTER INSERT OR UPDATE OR DELETE ON "requests"
  FOR EACH ROW EXECUTE FUNCTION history_record('text');
CREATE TRIGGER history AFTER INSERT OR UPDATE OR DELETE ON "feedback"
  FOR EACH ROW EXECUTE FUNCTION history_record('text');
-- A direct link's secret is no history.
CREATE TRIGGER history AFTER INSERT OR UPDATE OR DELETE ON "direct_links"
  FOR EACH ROW EXECUTE FUNCTION history_record('token');
-- What the pages of projects and teams say is kept whole, with what stood there before.
CREATE TRIGGER history AFTER INSERT OR UPDATE OR DELETE ON "groups"
  FOR EACH ROW EXECUTE FUNCTION history_record();
CREATE TRIGGER history AFTER INSERT OR UPDATE OR DELETE ON "steps"
  FOR EACH ROW EXECUTE FUNCTION history_record();
CREATE TRIGGER history AFTER INSERT OR UPDATE OR DELETE ON "tasks"
  FOR EACH ROW EXECUTE FUNCTION history_record();
CREATE TRIGGER history AFTER INSERT OR UPDATE OR DELETE ON "task_steps"
  FOR EACH ROW EXECUTE FUNCTION history_record();
CREATE TRIGGER history AFTER INSERT OR UPDATE OR DELETE ON "managers"
  FOR EACH ROW EXECUTE FUNCTION history_record();
CREATE TRIGGER history AFTER INSERT OR UPDATE OR DELETE ON "resource_sections"
  FOR EACH ROW EXECUTE FUNCTION history_record();
CREATE TRIGGER history AFTER INSERT OR UPDATE OR DELETE ON "resources"
  FOR EACH ROW EXECUTE FUNCTION history_record();
CREATE TRIGGER history AFTER INSERT OR UPDATE OR DELETE ON "announcements"
  FOR EACH ROW EXECUTE FUNCTION history_record();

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
