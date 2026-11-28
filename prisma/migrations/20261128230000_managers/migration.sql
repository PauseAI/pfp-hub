-- A project's managers: members whom whoever manages it made its managers, who manage it as
-- its creator does (2026-11-28; the vault's project ",get protest project template live on the
-- hub", Spec 20). A new table, which a membership takes with it: nothing that was there changes.
CREATE TABLE "managers" (
    "user_id" TEXT NOT NULL,
    "group_id" TEXT NOT NULL,

    CONSTRAINT "managers_pkey" PRIMARY KEY ("user_id","group_id")
);

CREATE INDEX "managers_group_id_idx" ON "managers"("group_id");

ALTER TABLE "managers" ADD CONSTRAINT "managers_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "managers" ADD CONSTRAINT "managers_user_id_group_id_fkey" FOREIGN KEY ("user_id", "group_id") REFERENCES "memberships"("user_id", "group_id") ON DELETE CASCADE ON UPDATE CASCADE;

