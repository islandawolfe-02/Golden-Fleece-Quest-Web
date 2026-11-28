#!/usr/bin/env bash
# Usage: scripts/run-tests.sh probes
# "probes": every probe file must FAIL the gate, for the rule it is named after.
# A gate that never failed is not evidence (same idea as tests/Probes in the services repo).
set -u
cd "$(dirname "$0")/.." || exit 2
failures=0

# expect_fail <label> <expected text in the output> <command...>
expect_fail() {
  local label="$1" expected="$2"
  shift 2
  local output
  if output=$("$@" 2>&1); then
    echo "FAIL $label: the gate passed, it must fail"
    failures=$((failures + 1))
  elif echo "$output" | grep -q "$expected"; then
    echo "OK   $label: failed with $expected"
  else
    echo "FAIL $label: failed, but not with $expected"
    echo "$output"
    failures=$((failures + 1))
  fi
}

lint_probe() { expect_fail "$1" "$2" npx eslint --no-ignore "tests/probes/$1"; }

run_probes() {
  lint_probe any-probe.ts "no-explicit-any"
  lint_probe non-null-probe.ts "no-non-null-assertion"
  lint_probe magic-number-probe.ts "no-magic-numbers"
  lint_probe brace-probe.ts "curly"
  lint_probe inner-html-probe.tsx "no-restricted-syntax"
  expect_fail implicit-any-probe.ts "TS7006" npx tsc -p tests/probes/tsconfig.json
}

case "${1:-}" in
  probes) run_probes ;;
  *) echo "usage: scripts/run-tests.sh probes"; exit 2 ;;
esac

if [ "$failures" -eq 0 ]; then echo "PASS probes (6 probes failed as required)"; else echo "FAILED $failures probe(s)"; fi
exit "$failures"
