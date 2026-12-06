BEGIN;
-- Additive migration. Existing users, roles and languages are not rewritten.
ALTER TABLE "user_roles" ADD COLUMN "system_key" VARCHAR(50);
CREATE UNIQUE INDEX "user_roles_system_key_key" ON "user_roles"("system_key");
-- Fail rather than silently merging existing accounts that differ only by case.
CREATE UNIQUE INDEX "users_email_normalized_key" ON "users" (LOWER("email"));
CREATE UNIQUE INDEX "users_oauth_provider_oauth_id_key" ON "users"("oauth_provider", "oauth_id");

INSERT INTO "user_roles" ("role_name", "description", "system_key")
VALUES ('Cliente', 'Cuenta pública sin acceso al personal del restaurante', 'public_customer');
INSERT INTO "languages" ("language_code", "language_name")
SELECT 'es', 'Español' WHERE NOT EXISTS (SELECT 1 FROM "languages" WHERE "language_code" = 'es');

CREATE TABLE "auth_sessions" (
  "id" UUID NOT NULL,
  "user_id" INTEGER NOT NULL,
  "token_hash" CHAR(64) NOT NULL,
  "expires_at" TIMESTAMPTZ(6) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "auth_sessions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "auth_sessions_token_hash_key" ON "auth_sessions"("token_hash");
CREATE INDEX "auth_sessions_user_id_idx" ON "auth_sessions"("user_id");
CREATE INDEX "auth_sessions_expires_at_idx" ON "auth_sessions"("expires_at");
ALTER TABLE "auth_sessions" ADD CONSTRAINT "auth_sessions_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
