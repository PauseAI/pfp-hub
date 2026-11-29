-- A team's roles (2026-11-29; the vault's item "create a role feature within Teams in the hub"):
-- a responsibility by name, with its text, and its holders, who are members of the role's team:
-- a holder's row is keyed to the role with its team and to that person's membership of that
-- team, which takes it with it, as a project's member takes their manager's row. Two new
-- tables: nothing that was there changes.
-- CreateTable
CREATE TABLE "roles" (
    "id" TEXT NOT NULL,
    "group_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role_holders" (
    "role_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "group_id" TEXT NOT NULL,

    CONSTRAINT "role_holders_pkey" PRIMARY KEY ("role_id","user_id")
);

-- CreateIndex
CREATE INDEX "roles_group_id_idx" ON "roles"("group_id");

-- CreateIndex
CREATE UNIQUE INDEX "roles_id_group_id_key" ON "roles"("id", "group_id");

-- CreateIndex
CREATE INDEX "role_holders_user_id_group_id_idx" ON "role_holders"("user_id", "group_id");

-- AddForeignKey
ALTER TABLE "roles" ADD CONSTRAINT "roles_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_holders" ADD CONSTRAINT "role_holders_role_id_group_id_fkey" FOREIGN KEY ("role_id", "group_id") REFERENCES "roles"("id", "group_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_holders" ADD CONSTRAINT "role_holders_user_id_group_id_fkey" FOREIGN KEY ("user_id", "group_id") REFERENCES "memberships"("user_id", "group_id") ON DELETE CASCADE ON UPDATE CASCADE;

