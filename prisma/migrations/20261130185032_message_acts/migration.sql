-- What a person did in messaging that its limit of a minute counts (2026-11-30; the vault's project
-- ",implement messaging in the hub", its Spec 14, as Simon decided it that day): a row each time
-- somebody sent a message, edited one, or put on or took off a reaction. Not recorded in history,
-- whose filling the limit is to bound. No row that was there changes: a table is added.

-- CreateTable
CREATE TABLE "message_acts" (
    "id" BIGSERIAL NOT NULL,
    "user_id" TEXT NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "message_acts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "message_acts_user_id_at_idx" ON "message_acts"("user_id", "at");

-- AddForeignKey
ALTER TABLE "message_acts" ADD CONSTRAINT "message_acts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

