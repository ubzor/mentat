#!/usr/bin/env bash
# Starts the local GigaAM streaming ASR server together with the backend
# (turbo runs this as a sibling of the Next.js `dev` script).
#
# The Python server lives in the GigaAM checkout (next to the model and
# its .venv), not in this repo. Override GIGAAM_HOME to relocate it.
#
# Server-side knobs (with defaults that work on this box):
#   ASR_HOST=0.0.0.0  ASR_PORT=8100  ASR_MODEL=v4_rnnt
#   ASR_CONTEXT_MS=160  ASR_BACKEND_URL=http://127.0.0.1:3000
set -euo pipefail

GIGAAM_HOME="${GIGAAM_HOME:-/var/www/gigaam}"
VENV_PY="$GIGAAM_HOME/.venv/bin/python"
SERVER="$GIGAAM_HOME/asr_server.py"

if [[ ! -x "$VENV_PY" || ! -f "$SERVER" ]]; then
  echo "[@mentat/asr] GigaAM home not found at $GIGAAM_HOME" >&2
  echo "[@mentat/asr] expected: .venv/bin/python + asr_server.py" >&2
  exit 1
fi

exec "$VENV_PY" "$SERVER"
