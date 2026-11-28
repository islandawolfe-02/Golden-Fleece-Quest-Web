#!/usr/bin/env bash
# Usage: bash scripts/run-supplied-checker.sh <page url> <hint mode>
#   e.g. bash scripts/run-supplied-checker.sh "http://127.0.0.1:5173/?boardId=reference" success
# Runs the supplied Chromium checker (browser-checks/supplied/rehearse.mjs, never edited) against a page.
# The checker's output is kept in evidence/supplied-checker-<mode>-<UTC time>.txt (a new file every run).
# Exit code = the checker's (0 pass, 1 a check failed), or 2 for a usage or setup problem.
# Needs the network the first time (npm ci and the Chromium download), then works from the local cache.
set -u -o pipefail
cd "$(dirname "$0")/.." || exit 2
repo_root=$(pwd)

page_url="${1:-}"
hint_mode="${2:-}"
case "$hint_mode" in
  success|validation|timeout) ;;
  *) echo "usage: bash scripts/run-supplied-checker.sh <page url> success|validation|timeout"; exit 2 ;;
esac
if [ -z "$page_url" ]; then echo "usage: bash scripts/run-supplied-checker.sh <page url> success|validation|timeout"; exit 2; fi

log_file="$repo_root/evidence/supplied-checker-$hint_mode-$(date -u +%Y%m%dT%H%M%SZ).txt"

cd browser-checks/supplied || exit 2
# npm ci uses the supplied lockfile as it is (playwright 1.61.0) and fails if it does not match.
npm ci --no-audit --no-fund || { echo "npm ci failed in browser-checks/supplied"; exit 2; }
# The browser build is downloaded once into the Playwright cache; a repeat run finds it there.
npx --no-install playwright install chromium || { echo "Chromium download failed (network needed)"; exit 2; }

{
  echo "supplied checker against: $page_url (hint mode $hint_mode)"
  echo "playwright: $(npx --no-install playwright --version)"
  echo "chromium: $(node --input-type=module -e "import { chromium } from 'playwright'; const b = await chromium.launch(); console.log(b.version()); await b.close();")"
  node rehearse.mjs "$page_url" "$hint_mode"
  echo "checker exit code: $?"
} 2>&1 | tee "$log_file"
checker_exit=${PIPESTATUS[0]}
echo "log kept: $log_file"
# The braces ran in a pipeline, so read the checker's code back from the log (set -o pipefail alone is not enough).
if grep -q '^PASS browser checks' "$log_file"; then exit 0; fi
if [ "$checker_exit" -ne 0 ]; then exit "$checker_exit"; fi
exit 1
