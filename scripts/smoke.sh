#!/bin/sh
# Local smoke test: real app + real SQL (PGlite behind a PostgREST-style shim, seeded with TEST FIXTURES).
# Everything runs inside this one process tree because background jobs die when a shell call returns.
set -u
cd "$(dirname "$0")/.."
node scripts/check-ports.mjs 54321 3100 || exit 1
cleanup() { kill ${NEXT:-} ${SHIM:-} 2>/dev/null; wait 2>/dev/null; }
trap cleanup EXIT INT TERM
SEED_FLAG="${1:-}"
node node_modules/tsx/dist/cli.mjs tests/e2e/postgrest-shim.ts $SEED_FLAG > /tmp/shim.log 2>&1 &
SHIM=$!
for i in $(seq 1 60); do grep -q "shim ready" /tmp/shim.log 2>/dev/null && break; sleep 1; done
export SUPABASE_URL=http://localhost:54321 SUPABASE_ANON_KEY=test-anon-key CRON_SECRET=s3cret NEXT_TELEMETRY_DISABLED=1
# Build WITH the database reachable, like a real deployment (the landing page is pre-rendered with data).
rm -rf .next
npx next build > /tmp/build.log 2>&1 || { echo "BUILD FAILED"; tail -20 /tmp/build.log; kill $SHIM; exit 1; }
node node_modules/next/dist/bin/next start -p 3100 > /tmp/next.log 2>&1 &
NEXT=$!
for i in $(seq 1 30); do curl -s -o /dev/null localhost:3100/api/suggest && break; sleep 1; done
export BASE=http://localhost:3100
sh "${SMOKE_CHECKS:-scripts/smoke-checks.sh}"
RC=$?
exit $RC
