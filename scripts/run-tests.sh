#!/usr/bin/env bash
# Usage: bash scripts/run-tests.sh probes
# "probes": every probe file must FAIL the gate, for the rule it is named after.
# A gate that never failed is not evidence (same idea as tests/Probes in the services repo).
# `npx --no-install` means nothing is ever fetched from the network: only the pinned tools run.
# The lint probes are checked with ONE eslint run (starting eslint 17 times took about 7 minutes on the
# /mnt/c disk); the verdict per probe file still comes from the rule ids eslint reported for that file.
set -u
cd "$(dirname "$0")/.." || exit 2
failures=0
probes_run=0
rules_by_file=""

# Matches the rule id as a whole word (so "max-lines" does not match "max-lines-per-function").
has_rule_id() { grep -Eq "(^|[^A-Za-z0-9-])$2([^A-Za-z0-9-]|\$)" <<<"$1"; }

# Turns eslint's JSON on stdin into one line per file: "<file name>: <rule ids reported, space separated>".
rules_per_file_from_json() {
  node -e '
    const path = require("node:path");
    const results = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
    for (const result of results) {
      const ids = new Set(result.messages.map((m) => m.ruleId ?? "parse-error"));
      console.log(path.basename(result.filePath) + ": " + [...ids].join(" "));
    }'
}

# Rules eslint reported for one probe file (empty text when it reported nothing).
rules_for() { grep -F "$1: " <<<"$rules_by_file" | head -n 1 | cut -d: -f2-; }

# expect_fail <label> <expected rule id> <command...>: for the tsc probe, which is not an eslint rule.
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

# lint_probe <file> <expected rule id>: the file must report that rule.
lint_probe() {
  local label="$1" expected="$2" rules
  rules=$(rules_for "$label")
  probes_run=$((probes_run + 1))
  if [ -z "${rules// /}" ]; then
    echo "FAIL $label: the gate passed, it must fail"
    failures=$((failures + 1))
  elif has_rule_id "$rules" "$expected"; then
    echo "OK   $label: failed with $expected"
  else
    echo "FAIL $label: failed, but not with $expected"
    echo "$rules"
    failures=$((failures + 1))
  fi
}

# lint_probe_passes <file>: the opposite check, proves a rule is not too strict.
lint_probe_passes() {
  local label="$1" rules
  rules=$(rules_for "$label")
  probes_run=$((probes_run + 1))
  if [ -n "${rules// /}" ]; then
    echo "FAIL $label: the gate failed, it must pass"
    echo "$rules"
    failures=$((failures + 1))
  elif ! grep -qF "$label: " <<<"$rules_by_file"; then
    echo "FAIL $label: eslint did not report on this file"
    failures=$((failures + 1))
  else
    echo "OK   $label: passed as required"
  fi
}

run_probes() {
  local json
  # eslint exits 1 when it finds errors, which is expected here, so its exit code is not used.
  json=$(npx --no-install eslint --no-ignore --format json tests/probes/ 2>/dev/null)
  rules_by_file=$(rules_per_file_from_json <<<"$json")
  if [ -z "$rules_by_file" ]; then
    echo "FAIL eslint produced no JSON report for tests/probes/"
    failures=$((failures + 1))
  fi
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
  lint_probe_passes allowed-type-literal-ok.ts
  expect_fail implicit-any-probe.ts "TS7006" npx --no-install tsc -p tests/probes/tsconfig.json
}

case "${1:-}" in
  probes) run_probes ;;
  *) echo "usage: bash scripts/run-tests.sh probes"; exit 2 ;;
esac

if [ "$failures" -eq 0 ]; then echo "PASS probes ($probes_run probes behaved as required)"; else echo "FAILED $failures of $probes_run probe(s)"; fi
exit "$failures"
