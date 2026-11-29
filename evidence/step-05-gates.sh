#!/usr/bin/env bash
# Runs the step 5 gates in order and prints each exit code. Output is redirected into evidence/step-05-green.txt by the caller.
cd "$(dirname "$0")/.." || exit 2
bash scripts/run-unit-tests.sh; echo "unit exit $?"
npm run lint 2>&1 | tail -25; echo "lint exit ${PIPESTATUS[0]}"
npm run typecheck 2>&1 | tail -25; echo "typecheck exit ${PIPESTATUS[0]}"
npm run build 2>&1 | tail -8; echo "build exit ${PIPESTATUS[0]}"
bash scripts/check-repo-hygiene.sh 2>&1 | tail -8; echo "hygiene exit ${PIPESTATUS[0]}"
bash tests/e2e/harness-selftest.sh 2>&1 | tail -5; echo "harness-selftest exit ${PIPESTATUS[0]}"
bash scripts/run-tests.sh probes 2>&1 | tail -4; echo "probes exit ${PIPESTATUS[0]}"
npm audit --omit=dev 2>&1 | tail -3; echo "audit-prod exit ${PIPESTATUS[0]}"
npm audit 2>&1 | tail -3; echo "audit-all exit ${PIPESTATUS[0]}"
