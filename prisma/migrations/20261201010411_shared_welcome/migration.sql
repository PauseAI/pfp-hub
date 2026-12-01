-- The welcome's text for everyone (2026-12-01; the vault's item `make the hub's acceptance email
-- a personal welcome from the admin who accepted`, Spec 9 to 15): one text in the hub, which any
-- admin changes on the welcome email's page, so that a new text needs no release. Until now the
-- standard text was the code's (`welcomeText` in emails/hub.tsx), which named the admin in its
-- first sentence and signed with their first name; the hub now adds that name on the line below
-- the text, as it adds the greeting above it, so that the text names no admin. It starts as
-- Matilda's final text (Spec 12) without what only she can say ("I’m Matilda." and her booking
-- link), word for word, her straight and curly quotes as they stand, with a slot for what the
-- admin says of the application, which "Accept and send" has filled in or deleted (Spec 3). An
-- admin's own version stays in "users"."welcome_text", which no admin had on 2026-12-01: nothing
-- moves.
-- CreateTable
CREATE TABLE "shared_welcome" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "text" TEXT NOT NULL,

    CONSTRAINT "shared_welcome_pkey" PRIMARY KEY ("id")
);

-- History (the migration `history`): its changes, as every table's, from its first text on.
CREATE TRIGGER history AFTER INSERT OR UPDATE OR DELETE ON "shared_welcome"
  FOR EACH ROW EXECUTE FUNCTION history_record();

-- Its paragraphs apart by an empty line, as an admin's field sends them (`lines` in lib/text.ts);
-- dollar-quoted, so that its apostrophes stand as they are.
INSERT INTO "shared_welcome" ("id", "text") VALUES (1, $welcome$On behalf of the People for a Pause team, welcome. We’re glad to have you onboard. [A sentence about something they wrote in their application.]

I'm here to help you and our other volunteers to play to their strengths and build a movement unlike anything the world has seen before, because we both know the occasion calls for it.

So what now? Please explore our Volunteer Hub. You'll find resources, and projects and teams you can apply to join. Start with “Get started” on the Projects page for the first steps.

We're committed to building this movement as fast as possible, so we're relying on the Hub to give you the interface you need with the community and the projects we're all working on together, but you can reach out to our team if you need anything; you can reply to this email or find me in the Hub. Our events are on our calendar: https://www.luma.com/pfp

Some of us use AI tools; of course, you don't have to, and plenty of what needs doing can be done as well or better without them.

I look forward to us playing our parts together to ensure humanity stays in control of AI.

Speak soon,$welcome$);
