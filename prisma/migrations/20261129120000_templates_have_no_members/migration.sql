-- Nobody is in a template (2026-11-29; the vault's item "take Members and For members out of a
-- template's Manage"; rule 30): a template's memberships go, its creator's and its applications
-- among them, and a manager with each (the cascade of "managers"). An open task of whoever was
-- in it is open again, as when a membership ends (rule 38). Making a project a template does the
-- same from now on (`updateSettings` in data/manage.ts). On production this is one row: the
-- membership of the one template's creator, who manages it as its creator and an admin still.
UPDATE "tasks" t SET "assignee_id" = NULL
FROM "groups" g
WHERE g."id" = t."group_id"
  AND g."template"
  AND NOT t."done"
  AND t."assignee_id" IS NOT NULL;

DELETE FROM "memberships" m
USING "groups" g
WHERE g."id" = m."group_id"
  AND g."template";
