ALTER TABLE "Cashout" ADD COLUMN "accountTitle" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Cashout" ALTER COLUMN "accountTitle" DROP DEFAULT;

ALTER TABLE "Rule" ADD COLUMN "dailyLimitKey" TEXT;

WITH ranked_daily_limits AS (
    SELECT
        "id",
        ROW_NUMBER() OVER (PARTITION BY "userId" ORDER BY "id") AS row_number
    FROM "Rule"
    WHERE "type" = 'DAILY_LIMIT'
)
DELETE FROM "Rule"
WHERE "id" IN (
    SELECT "id"
    FROM ranked_daily_limits
    WHERE row_number > 1
);

UPDATE "Rule"
SET "dailyLimitKey" = "userId"
WHERE "type" = 'DAILY_LIMIT';

CREATE UNIQUE INDEX "Rule_dailyLimitKey_key" ON "Rule"("dailyLimitKey");
