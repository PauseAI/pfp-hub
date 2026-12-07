-- An account may carry a direct link's invitation (rule 25; the vault's item "let whoever has a
-- prepared hub account in when they sign up with its address", 2026-12-07): set by hand, by no
-- page. While the account has only signed up and the link lets people in, every sign-in link
-- mailed to it carries the invitation. No account carries one to begin with.
ALTER TABLE "users" ADD COLUMN     "invitation_id" TEXT;

ALTER TABLE "users" ADD CONSTRAINT "users_invitation_id_fkey" FOREIGN KEY ("invitation_id") REFERENCES "direct_links"("id") ON DELETE SET NULL ON UPDATE CASCADE;
