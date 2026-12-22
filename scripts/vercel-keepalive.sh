#!/usr/bin/env bash
# Vercel function keep-alive (Hobby plan cold-start mitigation).
#
# Observed on 2026-12-22 (mentat-kl34.vercel.app): Vercel Hobby intermittently
# fails/stalls creating cold function instances. A request to a cold function
# then queues ~212 s and dies with NO response (curl HTTP 000), while functions
# that happen to have a warm instance answer in <3 s. Each Next.js route
# handler is its OWN function, so one warm route does not warm the others.
#
# Fix: ping every API path every few minutes so no function's instance ever
# scales to zero. Cost is negligible (16 tiny GETs per cycle).
#
# Run detached from the server that hosts this repo (see docs/OPS.md):
#   setsid nohup bash scripts/vercel-keepalive.sh >/tmp/mentat-keepalive.log 2>&1 &

BASE_URL="${VERCEL_KEEPALIVE_URL:-https://mentat-kl34.vercel.app}"
INTERVAL="${VERCEL_KEEPALIVE_INTERVAL:-180}" # seconds

paths=(
  /api/me
  /api/sync
  /api/sync/all
  /api/auth/login
  /api/auth/register
  /api/auth/logout
  /api/auth/forgot-password
  /api/auth/reset-password
  /api/auth/google
  /api/food
  /api/tasks
  /api/money
  /api/ai/parse
  /api/ai/transcribe
  /api/ai/food-estimate
)

echo "[keepalive] started: $BASE_URL every ${INTERVAL}s (pid $$)"
while true; do
  for p in "${paths[@]}"; do
    # Any response (even 404/405) means the function instance is alive.
    code=$(curl -s -m 30 -o /dev/null -w "%{http_code}" "$BASE_URL$p" || echo "ERR")
    echo "[$(date '+%F %T')] $p -> $code"
  done
  sleep "$INTERVAL"
done
