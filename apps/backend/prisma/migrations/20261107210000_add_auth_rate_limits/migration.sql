BEGIN;
CREATE TABLE "auth_rate_limits" (
  "key" CHAR(64) NOT NULL,
  "attempts" INTEGER NOT NULL CHECK ("attempts" >= 0),
  "reset_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "auth_rate_limits_pkey" PRIMARY KEY ("key")
);
CREATE INDEX "auth_rate_limits_reset_at_idx" ON "auth_rate_limits"("reset_at");
COMMIT;
