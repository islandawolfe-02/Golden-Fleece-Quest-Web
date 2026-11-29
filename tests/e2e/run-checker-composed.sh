#!/usr/bin/env bash
# Usage: bash tests/e2e/run-checker-composed.sh success|validation|timeout
# One run, start to finish: starts the backend (tests/e2e/composed-up.sh) and the Vite dev server, runs the
# supplied checker against http://127.0.0.1:<web port>/?boardId=reference, then stops only what it started.
# Everything listens on 127.0.0.1 only (owner network rule). Ports default to the SPARE range so a backend agent
# working in the services repo on 5055-5058 is never disturbed; PORT_API, PORT_HINT, PORT_STORE, PORT_HINT_SERVICE, PORT_WEB override.
# Exit code = the checker's (0 pass, 1 a check failed), or 2 for a setup problem.
set -u
cd "$(dirname "$0")/../.." || exit 2
mode="${1:-}"
case "$mode" in success|validation|timeout) ;; *) echo "usage: bash tests/e2e/run-checker-composed.sh success|validation|timeout"; exit 2 ;; esac

export PORT_API="${PORT_API:-15055}" PORT_HINT="${PORT_HINT:-15056}" PORT_STORE="${PORT_STORE:-15057}" PORT_HINT_SERVICE="${PORT_HINT_SERVICE:-15058}"
web_port="${PORT_WEB:-15173}"
if (exec 3<>"/dev/tcp/127.0.0.1/$web_port") 2>/dev/null; then echo "Port $web_port is already in use. Not starting."; exit 2; fi

# The cleanup is installed BEFORE anything is started, so an interrupt at any point still stops what was started.
workspace=""
web_pid=""
stop_all() {
  if [ -n "$web_pid" ]; then
    kill "$web_pid" 2>/dev/null
    wait "$web_pid" 2>/dev/null # so the dev server is really gone before the backend goes
  fi
  # No workspace yet (the start failed or never printed one): nothing recorded, nothing to stop.
  if [ -n "$workspace" ]; then
    bash tests/e2e/composed-up.sh stop "$workspace"
  fi
}
trap stop_all EXIT

up_log=$(mktemp)
HINT_MODE="$mode" bash tests/e2e/composed-up.sh start >"$up_log" 2>&1 || { cat "$up_log"; workspace=$(sed -n 's/^workspace: //p' "$up_log"); exit 2; }
cat "$up_log"
workspace=$(sed -n 's/^workspace: //p' "$up_log")
[ -n "$workspace" ] || { echo "composed-up printed no workspace; not starting the web server."; exit 2; }

API_PROXY_TARGET="http://127.0.0.1:$PORT_API" ./node_modules/.bin/vite --port "$web_port" --strictPort \
  >"$workspace/web.log" 2>&1 &
web_pid=$!
# The dev server can need over 30 s to start on the Windows disk while another build is running (seen 2026-11-29).
for _ in $(seq 1 "${VITE_WAIT_SECONDS:-120}"); do
  if curl -fs "http://127.0.0.1:$web_port/" >/dev/null; then break; fi
  sleep 1
done
curl -fs "http://127.0.0.1:$web_port/" >/dev/null || { echo "Vite did not answer:"; cat "$workspace/web.log"; exit 2; }

# Own page checks (layout, focus ring, motion) run instead of the supplied checker when PAGE_CHECK_SCRIPT names a file.
if [ -n "${PAGE_CHECK_SCRIPT:-}" ]; then
  node "$PAGE_CHECK_SCRIPT" "http://127.0.0.1:$web_port/?boardId=reference" "$mode"
  exit $?
fi
# Our own Playwright specs (row 16) run instead of the supplied checker when E2E_PLAYWRIGHT is set; E2E_PLAYWRIGHT_ARGS go to `playwright test`.
if [ -n "${E2E_PLAYWRIGHT:-}" ]; then
  # shellcheck disable=SC2086 # the arguments are meant to split into words
  E2E_BASE_URL="http://127.0.0.1:$web_port" E2E_HINT_MODE="$mode" ./node_modules/.bin/playwright test ${E2E_PLAYWRIGHT_ARGS:-}
  exit $?
fi
bash scripts/run-supplied-checker.sh "http://127.0.0.1:$web_port/?boardId=reference" "$mode"
