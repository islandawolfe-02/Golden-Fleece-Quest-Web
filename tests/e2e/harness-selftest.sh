#!/usr/bin/env bash
# Usage: bash tests/e2e/harness-selftest.sh
# Checks the two harness scripts without touching the real backend ports 5055-5057 (another run may use them):
# the busy-port refusal, the free-port pass, a real start/health/stop on spare ports, and the usage error.
set -u
cd "$(dirname "$0")/../.." || exit 2
failures=0
# Spare ports, far from the services repo's 5055-5058.
busy_port=15990
spare_api=15055
spare_hint=15056
spare_store=15057
spare_service=15058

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
output=$(PORT_API=$busy_port PORT_HINT=$spare_hint PORT_STORE=$spare_store PORT_HINT_SERVICE=$spare_service bash tests/e2e/composed-up.sh check-ports 2>&1)
code=$?
kill "$listener" 2>/dev/null
check "composed-up check-ports exits 1 when a port is busy" "$([ $code -eq 1 ]; echo $?)"
check "composed-up names the busy port in its message" "$(grep -q "Port $busy_port is already in use" <<<"$output"; echo $?)"

# 3. Free ports pass.
PORT_API=$spare_api PORT_HINT=$spare_hint PORT_STORE=$spare_store PORT_HINT_SERVICE=$spare_service bash tests/e2e/composed-up.sh check-ports >/dev/null 2>&1
check "composed-up check-ports exits 0 when the ports are free" "$?"

# 4. Start the real backend on the spare ports, ask /health, stop it, and see the port close.
start_output=$(PORT_API=$spare_api PORT_HINT=$spare_hint PORT_STORE=$spare_store PORT_HINT_SERVICE=$spare_service bash tests/e2e/composed-up.sh start 2>&1)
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

# 5. The supplied-checker wrapper trusts ONLY the checker's exit code (a stub stands in for the real checker).
stub_dir=$(mktemp -d)
printf 'echo "PASS browser checks"
exit 1
' >"$stub_dir/pass-line-then-fail.sh"
printf 'echo "PASS browser checks"
exit 0
' >"$stub_dir/pass.sh"
CHECKER_STUB="$stub_dir/pass-line-then-fail.sh" CHECKER_LOG_DIR="$stub_dir"   bash scripts/run-supplied-checker.sh "http://127.0.0.1:1/" success >/dev/null 2>&1
check "run-supplied-checker exits non-zero when the checker exits 1 even after a PASS line" "$([ $? -eq 1 ]; echo $?)"
CHECKER_STUB="$stub_dir/pass.sh" CHECKER_LOG_DIR="$stub_dir"   bash scripts/run-supplied-checker.sh "http://127.0.0.1:1/" success >/dev/null 2>&1
check "run-supplied-checker exits 0 when the checker exits 0" "$?"
# 5b. A RELATIVE stub and log folder are resolved against the folder the script was run from (not the repo).
repo_dir=$(pwd)
(cd "$stub_dir" && CHECKER_STUB=pass.sh CHECKER_LOG_DIR=rel-logs bash "$repo_dir/scripts/run-supplied-checker.sh" "http://127.0.0.1:1/" success >/dev/null 2>&1)
check "run-supplied-checker accepts a relative CHECKER_STUB" "$?"
ls "$stub_dir"/rel-logs/supplied-checker-success-*.txt >/dev/null 2>&1
check "run-supplied-checker writes the log into the relative CHECKER_LOG_DIR" "$?"
# 5c. A CHECKER_STUB that does not exist is a setup problem: exit 2 with a clear message (not a silent pass or 127).
missing_output=$(CHECKER_STUB="$stub_dir/no-such-checker.sh" CHECKER_LOG_DIR="$stub_dir" bash scripts/run-supplied-checker.sh "http://127.0.0.1:1/" success 2>&1)
missing_code=$?
check "run-supplied-checker exits 2 when CHECKER_STUB does not exist" "$([ $missing_code -eq 2 ]; echo $?)"
check "run-supplied-checker names the missing stub" "$(grep -q 'CHECKER_STUB not found' <<<"$missing_output"; echo $?)"
# 5d. The saved log is redacted at the source: the base folder becomes <base> (also its %20 form) and the home becomes <wsl-user>.
base_dir=$(dirname "$repo_dir")
printf 'echo "workspace: %s/Golden-Fleece-Quest-Web/x"
echo "encoded: %s/y"
echo "home: %s/.cache/z"
exit 0
' "$base_dir" "${base_dir// /%20}" "$HOME" >"$stub_dir/paths.sh"
mkdir -p "$stub_dir/redact-logs"
CHECKER_STUB="$stub_dir/paths.sh" CHECKER_LOG_DIR="$stub_dir/redact-logs" bash scripts/run-supplied-checker.sh "http://127.0.0.1:1/" success >/dev/null 2>&1
redacted_log=$(cat "$stub_dir"/redact-logs/supplied-checker-success-*.txt)
check "saved checker log has <base> and <wsl-user>" "$(grep -q '<base>' <<<"$redacted_log" && grep -q '<wsl-user>' <<<"$redacted_log"; echo $?)"
check "saved checker log has no raw base path" "$(grep -qF "$base_dir" <<<"$redacted_log"; [ $? -ne 0 ]; echo $?)"
check "saved checker log has no raw %20 base path" "$(grep -qF "${base_dir// /%20}" <<<"$redacted_log"; [ $? -ne 0 ]; echo $?)"
check "saved checker log has no raw home path" "$(grep -qF "$HOME" <<<"$redacted_log"; [ $? -ne 0 ]; echo $?)"
rm -rf "$stub_dir"

# 6. run-unit-tests.sh: passes the test exit code through, deletes its temp dir even on failure, and refuses /mnt/.
unit_root=$(mktemp -d)
printf 'exit 3\n' >"$unit_root/failing-tests.sh"
printf 'exit 0\n' >"$unit_root/passing-tests.sh"
unit_output=$(UNIT_TEST_TMP_ROOT="$unit_root" UNIT_TEST_STUB="$unit_root/failing-tests.sh" bash scripts/run-unit-tests.sh 2>&1)
check "run-unit-tests passes a failing test exit code (3) through" "$([ $? -eq 3 ]; echo $?)"
unit_temp=$(sed -n 's/^temp dir: //p' <<<"$unit_output")
check "run-unit-tests printed its temp dir" "$([ -n "$unit_temp" ]; echo $?)"
check "run-unit-tests deleted its temp dir after failing tests" "$([ ! -e "$unit_temp" ]; echo $?)"
check "run-unit-tests prints the tested commit" "$(grep -q '^tested commit: ' <<<"$unit_output"; echo $?)"
UNIT_TEST_TMP_ROOT="$unit_root" UNIT_TEST_STUB="$unit_root/passing-tests.sh" bash scripts/run-unit-tests.sh >/dev/null 2>&1
check "run-unit-tests exits 0 when the tests pass" "$?"
check "run-unit-tests leaves no temp dir behind" "$([ -z "$(ls "$unit_root" | grep unit-tests)" ]; echo $?)"
UNIT_TEST_TMP_ROOT=/mnt/c/anything UNIT_TEST_STUB="$unit_root/passing-tests.sh" bash scripts/run-unit-tests.sh >/dev/null 2>&1
check "run-unit-tests refuses a temp root under /mnt/ with exit 2" "$([ $? -eq 2 ]; echo $?)"
rm -rf "$unit_root"

# 7. run-checker-composed.sh cleans up safely (read from its text: running it needs the whole backend).
composed_script=tests/e2e/run-checker-composed.sh
trap_line=$(grep -n '^trap stop_all EXIT' "$composed_script" | head -1 | cut -d: -f1)
start_line=$(grep -n 'composed-up.sh start' "$composed_script" | head -1 | cut -d: -f1)
check "run-checker-composed installs its trap before it starts the backend" "$([ -n "$trap_line" ] && [ -n "$start_line" ] && [ "$trap_line" -lt "$start_line" ]; echo $?)"
check "run-checker-composed stops the backend only when it has a workspace" "$(grep -q 'if \[ -n "\$workspace" \]' "$composed_script"; echo $?)"
check "run-checker-composed waits for the vite process it killed" "$(grep -q 'wait "\$web_pid"' "$composed_script"; echo $?)"

if [ "$failures" -eq 0 ]; then echo "PASS harness-selftest"; else echo "FAILED $failures"; fi
exit "$failures"
