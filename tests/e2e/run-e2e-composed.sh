#!/usr/bin/env bash
# Usage: bash tests/e2e/run-e2e-composed.sh success|validation|timeout [playwright test arguments]
# Starts the composed backend (the model in the given HINT_MODE) and the Vite dev server, then runs our own Playwright
# specs (tests/e2e/*.spec.ts) against them, and stops only what it started. 127.0.0.1 only, on the spare ports
# (see run-checker-composed.sh). Exit code = Playwright's (0 all passed), or 2 for a setup problem.
mode="${1:-}"
if [ "$#" -gt 0 ]; then shift; fi
cd "$(dirname "$0")/../.." || exit 2
E2E_PLAYWRIGHT=1 E2E_PLAYWRIGHT_ARGS="$*" exec bash tests/e2e/run-checker-composed.sh "$mode"
