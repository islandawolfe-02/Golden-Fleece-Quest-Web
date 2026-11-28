#!/usr/bin/env bash
# Usage: bash scripts/run-tests.sh probes
# "probes": every probe file must FAIL the gate, for the rule it is named after.
# A gate that never failed is not evidence (same idea as tests/Probes in the services repo).
# `npx --no-install` means nothing is ever fetched from the network: only the pinned tools run.
set -u
cd "$(dirname "$0")/.." || exit 2
failures=0
probes_run=0

# Matches the rule id as a whole word (so "max-lines" does not match "max-lines-per-function").
has_rule_id() { grep -Eq "(^|[^A-Za-z0-9-])$2([^A-Za-z0-9-]|\$)" <<<"$1"; }

# expect_fail <label> <expected rule id> <command...>
expect_fail() {
  local label="$1" expected="$2"
  shift 2
  local output
  probes_run=$((probes_run + 1))
  if output=$("$@" 2>&1); then
    echo "FAIL $label: the gate passed, it must fail"
    failures=$((failures + 1))
  elif has_rule_id "$output" "$expected"; then
    echo "OK   $label: failed with $expected"
  else
    echo "FAIL $label: failed, but not with $expected"
    echo "$output"
    failures=$((failures + 1))
  fi
}

# expect_pass <label> <command...>: the opposite check, proves a rule is not too strict.
expect_pass() {
  local label="$1"
  shift
  local output
  probes_run=$((probes_run + 1))
  if output=$("$@" 2>&1); then
    echo "OK   $label: passed as required"
  else
    echo "FAIL $label: the gate failed, it must pass"
    echo "$output"
    failures=$((failures + 1))
  fi
}

lint_probe() { expect_fail "$1" "$2" npx --no-install eslint --no-ignore "tests/probes/$1"; }

run_probes() {
  lint_probe any-probe.ts "@typescript-eslint/no-explicit-any"
  lint_probe non-null-probe.ts "@typescript-eslint/no-non-null-assertion"
  lint_probe magic-number-probe.ts "@typescript-eslint/no-magic-numbers"
  lint_probe brace-probe.ts "curly"
  lint_probe inner-html-probe.tsx "no-restricted-syntax"
  lint_probe eqeqeq-probe.ts "eqeqeq"
  lint_probe nested-ternary-probe.ts "no-nested-ternary"
  lint_probe console-probe.ts "no-console"
  lint_probe eval-probe.ts "no-eval"
  lint_probe implied-eval-probe.ts "no-implied-eval"
  lint_probe new-func-probe.ts "no-new-func"
  lint_probe complexity-probe.ts "complexity"
  lint_probe max-lines-per-function-probe.ts "max-lines-per-function"
  lint_probe max-lines-probe.ts "max-lines"
  lint_probe rules-of-hooks-probe.tsx "react-hooks/rules-of-hooks"
  lint_probe exhaustive-deps-probe.tsx "react-hooks/exhaustive-deps"
  expect_pass allowed-type-literal-ok.ts npx --no-install eslint --no-ignore tests/probes/allowed-type-literal-ok.ts
  expect_fail implicit-any-probe.ts "TS7006" npx --no-install tsc -p tests/probes/tsconfig.json
}

case "${1:-}" in
  probes) run_probes ;;
  *) echo "usage: bash scripts/run-tests.sh probes"; exit 2 ;;
esac

if [ "$failures" -eq 0 ]; then echo "PASS probes ($probes_run probes behaved as required)"; else echo "FAILED $failures of $probes_run probe(s)"; fi
exit "$failures"
