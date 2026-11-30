#!/usr/bin/env bash
# Usage: bash scripts/run-supplied-checker.sh <page url> <hint mode>
#   e.g. bash scripts/run-supplied-checker.sh "http://127.0.0.1:5173/?boardId=reference" success
# Runs the supplied Chromium checker (browser-checks/supplied/rehearse.mjs, never edited) against a page.
# The checker's output is kept in evidence/supplied-checker-<mode>-<UTC time>.txt (a new file every run).
# Exit code = the checker's (0 pass, 1 a check failed), or 2 for a usage or setup problem.
# Needs the network the first time (npm ci and the Chromium download), then works from the local cache.
set -u -o pipefail
# Test seams for tests/e2e/harness-selftest.sh only: CHECKER_STUB replaces the real checker (and skips the setup),
# CHECKER_LOG_DIR keeps the self-test logs out of evidence/. Both are made absolute BEFORE the first cd, so a
# relative path means "relative to the folder you ran the script from", not to the repo.
checker_stub="${CHECKER_STUB:-}"
if [ -n "$checker_stub" ]; then
  # A `|| exit 2` after the substitution never fires (the assignment is last), so the file is checked directly.
  checker_stub="$(cd "$(dirname "$checker_stub")" 2>/dev/null && pwd)/$(basename "$checker_stub")"
  if [ ! -f "$checker_stub" ]; then echo "CHECKER_STUB not found: $checker_stub"; exit 2; fi
fi
log_dir="${CHECKER_LOG_DIR:-}"
if [ -n "$log_dir" ]; then mkdir -p "$log_dir" && log_dir="$(cd "$log_dir" && pwd)" || exit 2; fi

cd "$(dirname "$0")/.." || exit 2
repo_root=$(pwd)
[ -n "$log_dir" ] || log_dir="$repo_root/evidence"

page_url="${1:-}"
hint_mode="${2:-}"
case "$hint_mode" in
  success|validation|timeout) ;;
  *) echo "usage: bash scripts/run-supplied-checker.sh <page url> success|validation|timeout"; exit 2 ;;
esac
if [ -z "$page_url" ]; then echo "usage: bash scripts/run-supplied-checker.sh <page url> success|validation|timeout"; exit 2; fi

log_file="$log_dir/supplied-checker-$hint_mode-$(date -u +%Y%m%dT%H%M%SZ).txt"

cd browser-checks/supplied || exit 2
if [ -z "${CHECKER_STUB:-}" ]; then
# npm ci uses the supplied lockfile as it is (playwright 1.61.0) and fails if it does not match.
npm ci --no-audit --no-fund || { echo "npm ci failed in browser-checks/supplied"; exit 2; }
# The browser build is downloaded once into the Playwright cache; a repeat run finds it there.
npx --no-install playwright install chromium || { echo "Chromium download failed (network needed)"; exit 2; }
fi

{
  echo "supplied checker against: $page_url (hint mode $hint_mode)"
  if [ -n "${CHECKER_STUB:-}" ]; then
    bash "$checker_stub" "$page_url" "$hint_mode"
  else
    echo "playwright: $(npx --no-install playwright --version)"
    echo "chromium: $(node --input-type=module -e "import { chromium } from 'playwright'; const b = await chromium.launch(); console.log(b.version()); await b.close();")"
    node rehearse.mjs "$page_url" "$hint_mode"
  fi
  checker_rc=$?
  echo "checker exit code: $checker_rc"
  exit "$checker_rc"
} 2>&1 | tee "$log_file"
# The group is the first command in the pipeline, so PIPESTATUS[0] is the checker's exit code. The result is
# ONLY that code: the PASS line in the log is for people to read, never trusted over the exit code.
checker_exit=${PIPESTATUS[0]}
# The supplied checker prints absolute paths. Keep the saved log readable but free of local identity: the base folder
# (also its %20 form) becomes <base>, the home folder <wsl-user>. Only the file changes, not the terminal output.
base_dir=$(dirname "$repo_root")
sed -i -e "s|${base_dir// /%20}|<base>|g" -e "s|${base_dir}|<base>|g" -e "s|${HOME}|<wsl-user>|g" "$log_file"
echo "log kept: $log_file"
exit "$checker_exit"
