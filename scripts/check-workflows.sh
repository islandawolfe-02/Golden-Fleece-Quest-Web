#!/usr/bin/env bash
# Rules every workflow in this repo must keep (plan section 10; the SHA pins are checked by check-actions-pinned.sh).
# Usage: check-workflows.sh [workflow folder]      (default: .github/workflows)
# Each failure prints "FAIL <file>: rule=<name>: <why>". Rules:
#   permissions-missing                 every workflow starts with a top-level permissions: block (least privilege)
#   pull-request-target                 never used (it runs with secrets on code from a fork)
#   expression-in-run                   no ${{ }} inside a run: script; pass the value through env: instead (script injection)
#   other-secret                        the only secret a workflow may read is GITHUB_TOKEN; no secret is stored in files
#   write-permission-outside-release    packages: write and contents: write only in publish.yml and rollback.yml
#   deploy-command                      CI never deploys: no kubectl, argocd, helm, kustomize or minikube command
#   release-environment-missing         publish.yml and rollback.yml wait for the owner's approval (environment: release)
#   release-concurrency-missing         both use the shared concurrency group release-tag (one move of the tag at a time)
#   version-tag-overwrite               publish.yml refuses to overwrite an existing vX.Y.Z tag
#   hint-mode-matrix                    the e2e job runs the model's three HINT_MODE values
#   attribution-check-not-on-push       ci.yml runs on pull_request and on push
# Exit codes: 0 every rule holds; 1 a rule is broken; 2 no such folder.
set -u
cd "$(dirname "$0")/.." || exit 2
folder="${1:-.github/workflows}"
if [ ! -d "$folder" ]; then echo "no folder $folder"; exit 2; fi
fails=0

fail() {
  echo "FAIL $1: rule=$2: $3"
  fails=$((fails + 1))
}

# The file without its comment lines, so a sentence in a comment never satisfies or breaks a rule.
code_of() { grep -v '^[[:space:]]*#' "$1"; }

# Lines of run: scripts that contain a ${{ }} expression (single-line run: and the lines of a | or > block).
expressions_in_run() {
  awk '
    in_block {
      if ($0 ~ /^[[:space:]]*$/) next
      match($0, /^ */)
      if (RLENGTH > run_indent) { if ($0 ~ /\$\{\{/) print NR ": " $0; next }
      in_block = 0
    }
    /^[[:space:]]*(- )?run:/ {
      match($0, /^ */)
      run_indent = RLENGTH + ($0 ~ /^[[:space:]]*- run:/ ? 2 : 0)
      if ($0 ~ /run:[[:space:]]*[|>]/) { in_block = 1 } else if ($0 ~ /\$\{\{/) { print NR ": " $0 }
    }
  ' "$1"
}

check_every_workflow() {
  local file="$1" name code
  name="$(basename "$file")"
  code="$(code_of "$file")"
  grep -Eq '^permissions:' <<<"$code" || fail "$file" "permissions-missing" "no top-level permissions: block"
  grep -Eq 'pull_request_target' <<<"$code" && fail "$file" "pull-request-target" "pull_request_target runs with secrets on code from a fork"
  local expressions
  expressions="$(expressions_in_run "$file")"
  if [ -n "$expressions" ]; then fail "$file" "expression-in-run" "a \${{ }} expression sits inside a run: script (pass it through env:): $(head -n 1 <<<"$expressions")"; fi
  grep -Eo 'secrets\.[A-Za-z0-9_]+' <<<"$code" | grep -vx 'secrets.GITHUB_TOKEN' >/dev/null &&
    fail "$file" "other-secret" "a secret other than GITHUB_TOKEN is read"
  if [ "$name" != "publish.yml" ] && [ "$name" != "rollback.yml" ] && grep -Eq '(packages|contents):[[:space:]]*write' <<<"$code"; then
    fail "$file" "write-permission-outside-release" "only publish.yml and rollback.yml may have write permissions"
  fi
  grep -Eqi '(^|[^A-Za-z0-9_-])(kubectl|argocd|helm|kustomize|minikube)[[:space:]]' <<<"$code" && fail "$file" "deploy-command" "CI never deploys: a cluster tool is called"
}

check_release_workflow() {
  local file="$1" code
  [ -f "$file" ] || { fail "$file" "release-environment-missing" "the workflow file does not exist"; return; }
  code="$(code_of "$file")"
  grep -Eq '^[[:space:]]+environment:[[:space:]]*release[[:space:]]*$' <<<"$code" ||
    fail "$file" "release-environment-missing" "no environment: release, so the owner's approval is not required"
  grep -Eq 'group:[[:space:]]*release-tag[[:space:]]*$' <<<"$code" ||
    fail "$file" "release-concurrency-missing" "no concurrency group release-tag"
}

check_ci_workflow() {
  local file="$folder/ci.yml" code
  [ -f "$file" ] || { fail "$file" "attribution-check-not-on-push" "the workflow file does not exist"; return; }
  code="$(code_of "$file")"
  if ! grep -Eq '^  push:' <<<"$code" || ! grep -Eq '^  pull_request:' <<<"$code"; then
    fail "$file" "attribution-check-not-on-push" "ci.yml must run on pull_request and on push"
  fi
  grep -Eq 'hint_mode:[[:space:]]*\[success,[[:space:]]*validation,[[:space:]]*timeout\]' <<<"$code" ||
    fail "$file" "hint-mode-matrix" "the e2e job needs hint_mode: [success, validation, timeout]"
}

for file in "$folder"/*.yml; do
  [ -f "$file" ] && check_every_workflow "$file"
done
check_release_workflow "$folder/publish.yml"
check_release_workflow "$folder/rollback.yml"
check_ci_workflow
grep -Eq 'echo "refusing: .*already exists' "$folder/publish.yml" 2>/dev/null ||
  fail "$folder/publish.yml" "version-tag-overwrite" "publish.yml must refuse to overwrite an existing vX.Y.Z tag"

if [ "$fails" -gt 0 ]; then
  echo "FAIL: $fails workflow rule(s) broken"
  exit 1
fi
echo "PASS: every workflow rule holds"
exit 0
