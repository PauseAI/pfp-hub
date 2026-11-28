-- The Resources page is its sections, each with its resources, which admins add, change, move
-- and remove on the page, in place of one markdown text (2026-11-28; the vault's task "let
-- admins add resources on the hub's Resources page, in sections"). Production had no text then.
-- A text written since would go with its table: the migration stops instead, and its sections
-- are made by hand first. The seed's text, and what the walkthrough types, link example.com
-- alone; somebody's real text links elsewhere.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "resources_page" WHERE "text" ~ 'https?://(?!example\.com)') THEN
    RAISE EXCEPTION 'The Resources page has a text: move it into resource sections first';
  END IF;
END $$;

DROP TABLE "resources_page";

CREATE TABLE "resource_sections" (
    "id" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "resource_sections_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "resources" (
    "id" TEXT NOT NULL,
    "section_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "resources_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "resources_section_id_idx" ON "resources"("section_id");

ALTER TABLE "resources" ADD CONSTRAINT "resources_section_id_fkey" FOREIGN KEY ("section_id") REFERENCES "resource_sections"("id") ON DELETE CASCADE ON UPDATE CASCADE;
