#!/usr/bin/env bash
# Usage: bash tests/e2e/capture-evidence-selftest.sh
# Proves scripts/capture-evidence.mjs --check-only passes a folder with every planned screenshot and fails when one
# is missing or empty. The folders are made in a temp dir; nothing in the repo is touched. It needs no browser.
set -u
cd "$(dirname "$0")/../.." || exit 2
script="scripts/capture-evidence.mjs"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
failures=0

# The planned file names come from the script itself, so this test cannot drift from it.
planned=$(node --input-type=module -e "import { plannedFiles } from './$script'; console.log(plannedFiles().join('\n'));") || { echo "FAIL cannot read the planned files from $script"; exit 1; }

# make_folder <name>: a folder holding every planned file, each with some content.
make_folder() {
  local dir="$work/$1" name
  mkdir -p "$dir"
  while IFS= read -r name; do printf 'png' > "$dir/$name"; done <<<"$planned"
  echo "$dir"
}

# expect <name> <expected exit> <folder>
expect() {
  local name=$1 expected=$2 dir=$3 actual
  node "$script" --check-only "$dir" >"$work/out.txt" 2>&1
  actual=$?
  if [ "$actual" -eq "$expected" ]; then echo "OK   $name"; else echo "FAIL $name (expected exit $expected, got $actual)"; failures=$((failures + 1)); fi
}

expect "a folder with every planned screenshot passes" 0 "$(make_folder complete)"

missing_one=$(make_folder missing-one)
first=$(head -n 1 <<<"$planned")
rm "$missing_one/$first"
expect "a folder missing one screenshot fails" 1 "$missing_one"
if grep -q "$first" "$work/out.txt"; then echo "OK   the failure names the missing file"; else echo "FAIL the failure does not name $first"; failures=$((failures + 1)); fi

empty_one=$(make_folder empty-one)
: > "$empty_one/$first"
expect "a folder with an empty screenshot fails" 1 "$empty_one"

mkdir -p "$work/nothing"
expect "an empty folder fails" 1 "$work/nothing"

if [ "$failures" -gt 0 ]; then echo "FAIL capture-evidence-selftest ($failures)"; exit 1; fi
echo "PASS capture-evidence-selftest"
