BEGIN;
CREATE TABLE "oauth_transactions" (
 "state_hash" CHAR(64) PRIMARY KEY,
 "browser_hash" CHAR(64) NOT NULL,
 "code_verifier" VARCHAR(128) NOT NULL,
 "nonce" VARCHAR(128) NOT NULL,
 "expires_at" TIMESTAMPTZ(3) NOT NULL
);
CREATE INDEX "oauth_transactions_expires_at_idx" ON "oauth_transactions"("expires_at");
COMMIT;
