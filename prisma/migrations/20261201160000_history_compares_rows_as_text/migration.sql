-- History tells a row that changed from one that did not by its text, byte for byte, not by
-- comparing the two as jsonb (2026-12-01; found by the vault's item "limit what one person writes
-- in a day in messaging in the hub"). jsonb compares its strings by the database's collation
-- (en_US.utf8, of glibc), which takes time quadratic in the length of two strings that differ
-- and have no letters, only emoji, dashes and the like: two of 4,000 emoji took 1.7 s, two of
-- 40,000 (a message, edited once) 169 s, in which the update held its row, its connection and a
-- core of the database, longer the longer the text (a profile's about, up to a megabyte). The
-- text of a jsonb is canonical (its keys in one order, each once), and two equal rows have the
-- same; a numeric column that changes only its scale (1.0 to 1.00) counts as a change now, and
-- no table of the hub has one. Otherwise as the migration `deleted_accounts_keep_messages` had it.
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
  IF TG_OP = 'UPDATE' AND (was - 'updated_at')::text = (became - 'updated_at')::text THEN
    RETURN NULL;
  END IF;
  INSERT INTO history (table_name, op, before, after) VALUES (TG_TABLE_NAME, TG_OP, was, became);
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'history: % on "%" was not recorded: %', TG_OP, TG_TABLE_NAME, SQLERRM;
  RETURN NULL;
END;
$$;
