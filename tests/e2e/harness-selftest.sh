#!/usr/bin/env bash
# Usage: bash tests/e2e/harness-selftest.sh
# Checks the two harness scripts without touching the real backend ports 5055-5057 (another run may use them):
# the busy-port refusal, the free-port pass, a real start/health/stop on spare ports, and the usage error.
set -u
cd "$(dirname "$0")/../.." || exit 2
failures=0
# Spare ports, far from the services repo's 5055-5057.
busy_port=15990
spare_api=15055
spare_hint=15056
spare_store=15057

check() { # check <name> <condition exit code>
  if [ "$2" -eq 0 ]; then echo "OK   $1"; else echo "FAIL $1"; failures=$((failures + 1)); fi
}

# 1. A bad hint mode is a usage error (exit 2), and nothing is downloaded.
bash scripts/run-supplied-checker.sh "http://127.0.0.1:1/" nonsense >/dev/null 2>&1
check "run-supplied-checker rejects an unknown hint mode with exit 2" "$([ $? -eq 2 ]; echo $?)"

# 2. A busy port makes composed-up refuse, with a clear message.
python3 -m http.server "$busy_port" --bind 127.0.0.1 >/dev/null 2>&1 &
listener=$!
sleep 1
output=$(PORT_API=$busy_port PORT_HINT=$spare_hint PORT_STORE=$spare_store bash tests/e2e/composed-up.sh check-ports 2>&1)
code=$?
kill "$listener" 2>/dev/null
check "composed-up check-ports exits 1 when a port is busy" "$([ $code -eq 1 ]; echo $?)"
check "composed-up names the busy port in its message" "$(grep -q "Port $busy_port is already in use" <<<"$output"; echo $?)"

# 3. Free ports pass.
PORT_API=$spare_api PORT_HINT=$spare_hint PORT_STORE=$spare_store bash tests/e2e/composed-up.sh check-ports >/dev/null 2>&1
check "composed-up check-ports exits 0 when the ports are free" "$?"

# 4. Start the real backend on the spare ports, ask /health, stop it, and see the port close.
start_output=$(PORT_API=$spare_api PORT_HINT=$spare_hint PORT_STORE=$spare_store bash tests/e2e/composed-up.sh start 2>&1)
start_code=$?
check "composed-up start succeeds on spare ports" "$start_code"
workspace=$(sed -n 's/^workspace: //p' <<<"$start_output")
if [ "$start_code" -eq 0 ]; then
  curl -fs "http://127.0.0.1:$spare_api/health" >/dev/null
  check "game-api answers /health" "$?"
  PORT_API=$spare_api bash tests/e2e/composed-up.sh stop "$workspace" >/dev/null
  sleep 2
  curl -fs "http://127.0.0.1:$spare_api/health" >/dev/null 2>&1
  check "game-api no longer answers after stop" "$([ $? -ne 0 ]; echo $?)"
else
  echo "$start_output"
fi

if [ "$failures" -eq 0 ]; then echo "PASS harness-selftest"; else echo "FAILED $failures"; fi
exit "$failures"
