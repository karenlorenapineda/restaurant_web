#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

# Dedicated container with no shared volume or fixed database port.
# Existing application containers and databases are never used by this script.
container_id="$(docker run --detach --rm --publish 127.0.0.1::5432 \
  --env POSTGRES_PASSWORD=social-test-only \
  --env POSTGRES_DB=picasso_permissions_integration postgres:17-alpine)"
trap 'docker rm --force "$container_id" >/dev/null' EXIT
for attempt in {1..50}; do
  if docker exec "$container_id" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; then break; fi
  sleep 0.2
done
db_address="$(docker port "$container_id" 5432/tcp)"
export DATABASE_URL="postgresql://postgres:social-test-only@${db_address}/picasso_permissions_integration?schema=public"
export CHAT_ENCRYPTION_KEY="0123456789abcdef0123456789abcdef"
node_modules/.bin/tsc -p apps/backend/tsconfig.build.json
ANALYTICS_REALTIME_INTERVAL_MS=5000 node scripts/permissions-integration-smoke.cjs
