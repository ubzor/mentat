#!/usr/bin/env bash
# Vercel function keep-alive (Hobby plan cold-start mitigation).
#
# Observed on 2026-12-22 (mentat-kl34.vercel.app): Vercel Hobby intermittently
# fails/stalls creating cold function instances. A request to a cold function
# then queues ~212 s and dies with NO response (curl HTTP 000), while functions
# that happen to have a warm instance answer in <3 s. Each Next.js route
# handler is its OWN function, so one warm route does not warm the others.
#
# A ping every 180 s was NOT enough (added 2026-12-22, second revision):
# even with the pings running, /api/me and /api/sync still died every
# ~5-7 min (000ERR in the log at 13:56, 14:03, 14:07, 14:23) — apparently
# the warm window on Hobby is shorter than 180 s, so user requests arrived
# at functions whose instance was already gone. Now: ping every 60 s, and
# on a dead response retry the same path up to 3 times (10 s apart) — each
# retry is another instantiation attempt, and Hobby eventually succeeds.
#
# Run detached from the server that hosts this repo (see docs/OPS.md):
#   setsid nohup bash scripts/vercel-keepalive.sh >/tmp/mentat-keepalive.log 2>&1 &

BASE_URL="${VERCEL_KEEPALIVE_URL:-https://mentat-kl34.vercel.app}"
INTERVAL="${VERCEL_KEEPALIVE_INTERVAL:-60}" # seconds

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

# True when curl did NOT get an HTTP response back (queue death).
is_dead() {
  case "$1" in
    [2-5][0-9][0-9]) return 1 ;;
    *) return 0 ;;
  esac
}

ping_path() {
  local p="$1" code attempt
  code=$(curl -s -m 30 -o /dev/null -w "%{http_code}" "$BASE_URL$p" || echo "ERR")
  for attempt in 1 2 3; do
    is_dead "$code" || break
    echo "[$(date '+%F %T')] $p -> $code (dead; retry $attempt/3 in 10s)"
    sleep 10
    code=$(curl -s -m 30 -o /dev/null -w "%{http_code}" "$BASE_URL$p" || echo "ERR")
  done
  echo "[$(date '+%F %T')] $p -> $code"
}

echo "[keepalive] started: $BASE_URL every ${INTERVAL}s (pid $$)"
while true; do
  for p in "${paths[@]}"; do
    ping_path "$p"
  done
  sleep "$INTERVAL"
done
