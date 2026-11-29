#!/usr/bin/env bash
# Guard for step 0: repo hygiene and the supplied checker files being unchanged.
# Hashes are the ones recorded at import time in evidence/step-00-supplied-hashes.txt.
set -u
cd "$(dirname "$0")/.." || exit 2
failures=0
fail() { echo "FAIL $1"; failures=$((failures + 1)); }

supplied_checker_files_are_unchanged() {
  local recorded="evidence/step-00-supplied-hashes.txt"
  if [ ! -f "$recorded" ]; then fail "supplied_checker_files_are_unchanged: $recorded is missing"; return; fi
  local name
  for name in rehearse.mjs package.json package-lock.json; do
    local expected actual
    expected=$(grep -E "^[0-9a-f]{64}  browser-checks/supplied/$name$" "$recorded" | cut -d' ' -f1)
    if [ ! -f "browser-checks/supplied/$name" ]; then fail "supplied_checker_files_are_unchanged: $name is missing"; continue; fi
    actual=$(sha256sum "browser-checks/supplied/$name" | cut -d' ' -f1)
    if [ -z "$expected" ] || [ "$expected" != "$actual" ]; then fail "supplied_checker_files_are_unchanged: $name differs from the recorded hash"; fi
  done
}

repo_has_no_remote() {
  if [ -n "$(git remote -v)" ]; then fail "repo_has_no_remote: a remote is set"; fi
}

evidence_is_not_ignored() {
  if git check-ignore -q evidence/x.txt; then fail "evidence_is_not_ignored: .gitignore hides evidence/"; fi
}

gitattributes_forces_lf() {
  if ! grep -q 'eol=lf' .gitattributes 2>/dev/null; then fail "gitattributes_forces_lf: eol=lf is missing"; fi
}

no_local_identity_or_tool_names() {
  if ! bash scripts/check-no-local-identity.sh >/dev/null; then fail "no_local_identity_or_tool_names: run scripts/check-no-local-identity.sh for the files"; fi
}

supplied_checker_files_are_unchanged
repo_has_no_remote
evidence_is_not_ignored
gitattributes_forces_lf
no_local_identity_or_tool_names
if [ "$failures" -eq 0 ]; then echo "PASS check-repo-hygiene (5 checks)"; else echo "FAILED $failures"; fi
exit "$failures"
