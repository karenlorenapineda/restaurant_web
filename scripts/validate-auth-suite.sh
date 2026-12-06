#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
container_id=""
cleanup() { if [[ -n "$container_id" ]]; then docker rm --force "$container_id" >/dev/null; container_id=""; fi; }
trap cleanup EXIT
run_check() {
 local database="$1" script="$2"
 container_id="$(docker run --detach --rm --publish 127.0.0.1::5432 --env POSTGRES_PASSWORD=auth-test-only --env POSTGRES_DB="$database" postgres:17-alpine)"
 for attempt in {1..50}; do
  if docker exec "$container_id" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; then break; fi
  sleep 0.2
 done
 local address
 address="$(docker port "$container_id" 5432/tcp)"
 if [[ "$script" == "scripts/initialize-admin-smoke.cjs" ]]; then
  DATABASE_URL="postgresql://postgres:auth-test-only@${address}/${database}" node node_modules/prisma/build/index.js migrate deploy --schema apps/backend/prisma/schema.prisma
 fi
 DATABASE_URL="postgresql://postgres:auth-test-only@${address}/${database}" CHAT_ENCRYPTION_KEY="0123456789abcdef0123456789abcdef" node "$script"
 cleanup
}
node_modules/.bin/tsc -p apps/backend/tsconfig.build.json
node --test scripts/integration-helpers.test.cjs
run_check picasso_auth_integration scripts/auth-integration-smoke.cjs
run_check picasso_auth_rate_limit_integration scripts/auth-rate-limit-smoke.cjs
run_check picasso_oauth_integration scripts/oauth-integration-smoke.cjs

run_check picasso_admin_initialization_test scripts/initialize-admin-smoke.cjs
