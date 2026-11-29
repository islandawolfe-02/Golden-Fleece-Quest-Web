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

# Turns eslint's JSON on stdin into one line per file: "<file name><TAB><rule ids reported, space separated>".
rules_per_file_from_json() {
  node -e '
    const path = require("node:path");
    const results = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
    for (const result of results) {
      const ids = new Set(result.messages.map((m) => m.ruleId ?? "parse-error"));
      console.log(path.basename(result.filePath) + "	" + [...ids].join(" "));
    }'
}

# report_has_file <file>: is there a report line whose first field is exactly this file name?
report_has_file() { awk -F'	' -v f="$1" '$1 == f { found = 1 } END { exit !found }' <<<"$rules_by_file"; }

# Rules eslint reported for one probe file (empty text when it reported nothing). Exact match on the first field,
# so "any-probe.ts" never matches inside "implicit-any-probe.ts".
rules_for() { awk -F'	' -v f="$1" '$1 == f { print $2; exit }' <<<"$rules_by_file"; }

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
  if ! report_has_file "$label"; then
    echo "FAIL $label: eslint did not report on this file"
    failures=$((failures + 1))
  elif [ -z "${rules// /}" ]; then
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
  if ! report_has_file "$label"; then
    echo "FAIL $label: eslint did not report on this file"
    failures=$((failures + 1))
  elif [ -n "${rules// /}" ]; then
    echo "FAIL $label: the gate failed, it must pass"
    echo "$rules"
    failures=$((failures + 1))
  else
    echo "OK   $label: passed as required"
  fi
}

# verdict_failures <command...>: runs one verdict function in a subshell and prints how many failures it counted.
verdict_failures() { ( failures=0; probes_run=0; "$@" >/dev/null 2>&1; echo "$failures" ); }

# expect_failures <name> <expected count> <command...>: one self-test check of a verdict function.
expect_failures() {
  local name="$1" expected="$2" actual
  shift 2
  actual=$(verdict_failures "$@")
  if [ "$actual" -eq "$expected" ]; then
    echo "OK   selftest: $name"
  else
    echo "FAIL selftest: $name (expected $expected failure(s), got $actual)"
    failures=$((failures + 1))
  fi
}

# selftest: feeds the verdict functions fake eslint reports (no eslint run) to prove every failure branch fails.
run_selftest() {
  local tab=$'	' any_rule="@typescript-eslint/no-explicit-any"
  # (a) the report names only implicit-any-probe.ts: any-probe.ts must not match inside that name.
  rules_by_file="implicit-any-probe.ts${tab}${any_rule}"
  expect_failures "a probe missing from the report fails (no substring match)" 1 lint_probe any-probe.ts "$any_rule"
  # (b) a bad probe that reported no rule.
  rules_by_file="any-probe.ts${tab}"
  expect_failures "a bad probe reporting no rule fails" 1 lint_probe any-probe.ts "$any_rule"
  # (c) a bad probe that reported the wrong rule.
  rules_by_file="any-probe.ts${tab}eqeqeq"
  expect_failures "a bad probe reporting the wrong rule fails" 1 lint_probe any-probe.ts "$any_rule"
  # (d) an -ok probe that reported a rule.
  rules_by_file="allowed-type-literal-ok.ts${tab}${any_rule}"
  expect_failures "an -ok probe reporting a rule fails" 1 lint_probe_passes allowed-type-literal-ok.ts
  # (e) the correct report passes both kinds.
  rules_by_file="any-probe.ts${tab}${any_rule}"$'
'"allowed-type-literal-ok.ts${tab}"
  expect_failures "a bad probe reporting its rule passes" 0 lint_probe any-probe.ts "$any_rule"
  expect_failures "an -ok probe reporting nothing passes" 0 lint_probe_passes allowed-type-literal-ok.ts
  # An -ok probe that is missing from the report must also fail.
  rules_by_file="any-probe.ts${tab}${any_rule}"
  expect_failures "an -ok probe missing from the report fails" 1 lint_probe_passes allowed-type-literal-ok.ts
  probes_run=7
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
  selftest) run_selftest ;;
  unit) bash scripts/run-unit-tests.sh; exit $? ;; # the unit tests run from a copy on the Linux disk
  harbour) bash scripts/check-harbour.sh; exit $? ;; # exit 3 = PENDING (placeholders), never a pass
  all) # unit tests, lint probes, the harbour check and the YAML parse check; PENDING is shown, and is not a pass
    bash scripts/run-unit-tests.sh; unit_status=$?
    bash scripts/run-tests.sh probes; probes_status=$?
    bash scripts/check-harbour.sh; harbour_status=$?
    bash scripts/check-yaml.sh .github; yaml_status=$?
    echo "unit exit $unit_status, probes exit $probes_status, harbour check exit $harbour_status, yaml check exit $yaml_status (3 = PENDING, not a pass)"
    if [ "$unit_status" -ne 0 ] || [ "$probes_status" -ne 0 ] || { [ "$harbour_status" -ne 0 ] && [ "$harbour_status" -ne 3 ]; } || { [ "$yaml_status" -ne 0 ] && [ "$yaml_status" -ne 3 ]; }; then echo "FAILED"; exit 1; fi
    if [ "$harbour_status" -eq 3 ] || [ "$yaml_status" -eq 3 ]; then echo "PENDING: nothing failed, but the harbour check or the yaml check is PENDING"; exit 3; fi
    echo "PASS all"; exit 0 ;;
  *) echo "usage: bash scripts/run-tests.sh probes|selftest|unit|harbour|all"; exit 2 ;;
esac

if [ "$failures" -eq 0 ]; then echo "PASS probes ($probes_run probes behaved as required)"; else echo "FAILED $failures of $probes_run probe(s)"; fi
exit "$failures"
