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
#   legacy-checker-in-ci                the archived checker is retained for manual use, not the current-layout gate
#   browser-tests-missing               CI must run the current-layout browser/accessibility suite
#   ci-trigger                          ci.yml runs on pull_request and workflow_call only (a push trigger would run it twice)
#   pending-reads-as-pass               no run: script says exit 0 (a PENDING step must fail, never read as green)
#   compose-missing-not-failing         ci.yml ends the e2e and image-smoke jobs with exit 3 while tests/e2e/compose.yaml is missing
#   continue-on-error                   never used (it would turn a failed gate green)
#   publish-without-ci                  publish.yml calls ci.yml and push-image needs it (so e2e and image-smoke must pass first)
#   release-guard-missing               the first step of a job that uses environment: release checks the RELEASE_ENVIRONMENT_READY variable
#   checkout-persists-credentials       every actions/checkout sets persist-credentials: false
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
  # shortcut: any "exit 0" is refused, not only one after a PENDING message; a script that needs it can use "true" or an if.
  grep -Eq '(^|[^A-Za-z0-9_])exit 0([^0-9]|$)' <<<"$code" && fail "$file" "pending-reads-as-pass" "a run: script says exit 0; a PENDING step must exit 3 and fail the job"
  grep -Eq 'continue-on-error' <<<"$code" && fail "$file" "continue-on-error" "continue-on-error would turn a failed gate green"
  # Every actions/checkout step must set persist-credentials: false (the token is not left in .git/config).
  local unsafe
  unsafe="$(awk '
    function close_step() { if (in_checkout && !ok) bad = bad + 1 }
    /^[[:space:]]*-[[:space:]]/ { close_step(); in_checkout = 0; ok = 0 }
    /uses:[[:space:]]*actions\/checkout@/ { in_checkout = 1 }
    in_checkout && /persist-credentials:[[:space:]]*false/ { ok = 1 }
    END { close_step(); print bad + 0 }
  ' <<<"$code")"
  if [ "$unsafe" != "0" ]; then fail "$file" "checkout-persists-credentials" "$unsafe actions/checkout step(s) lack persist-credentials: false"; fi
}

check_release_workflow() {
  local file="$1" code
  [ -f "$file" ] || { fail "$file" "release-environment-missing" "the workflow file does not exist"; return; }
  code="$(code_of "$file")"
  grep -Eq '^[[:space:]]+environment:[[:space:]]*release[[:space:]]*$' <<<"$code" ||
    fail "$file" "release-environment-missing" "no environment: release, so the owner's approval is not required"
  grep -Eq 'group:[[:space:]]*release-tag[[:space:]]*$' <<<"$code" ||
    fail "$file" "release-concurrency-missing" "no concurrency group release-tag"
  # GitHub creates a missing environment with no reviewers, so the first step after "steps:" must stop unless the owner set the variable.
  awk '
    /^[[:space:]]+environment:[[:space:]]*release/ { in_env = 1; next }
    in_env && /^[[:space:]]+steps:/ { in_steps = 1; next }
    in_steps && /RELEASE_ENVIRONMENT_READY/ { found = 1; exit }
    in_steps && /uses:/ { exit }
    END { exit !found }
  ' <<<"$code" ||
    fail "$file" "release-guard-missing" "the first step of the release job must check the RELEASE_ENVIRONMENT_READY variable"
}

check_ci_workflow() {
  local file="$folder/ci.yml" code
  [ -f "$file" ] || { fail "$file" "ci-trigger" "the workflow file does not exist"; return; }
  code="$(code_of "$file")"
  # A push trigger would run every pull request twice. A push to main goes through publish.yml, which calls this file.
  if grep -Eq '^  push:' <<<"$code" || ! grep -Eq '^  pull_request:' <<<"$code" || ! grep -Eq '^  workflow_call:' <<<"$code"; then
    fail "$file" "ci-trigger" "ci.yml must run on pull_request and workflow_call, and not on push"
  fi
  if [ "$(grep -c 'exit 3' <<<"$code")" -lt 2 ]; then
    fail "$file" "compose-missing-not-failing" "the e2e and image-smoke jobs must each exit 3 while tests/e2e/compose.yaml is missing"
  fi
  grep -Eq 'hint_mode:[[:space:]]*\[success,[[:space:]]*validation,[[:space:]]*timeout\]' <<<"$code" ||
    fail "$file" "hint-mode-matrix" "the e2e job needs hint_mode: [success, validation, timeout]"
  grep -Eq 'run-supplied-checker\.sh|browser-checks/supplied/rehearse\.mjs' <<<"$code" &&
    fail "$file" "legacy-checker-in-ci" "the archived checker must not replace the current-layout tests"
  grep -Eq '^[[:space:]]*npx (--no-install )?playwright test([[:space:]]|$)' <<<"$code" ||
    fail "$file" "browser-tests-missing" "CI must execute the current-layout browser/accessibility suite"
}

for file in "$folder"/*.yml; do
  [ -f "$file" ] && check_every_workflow "$file"
done
check_release_workflow "$folder/publish.yml"
check_release_workflow "$folder/rollback.yml"
check_ci_workflow
grep -Eq 'echo "refusing: .*already exists' "$folder/publish.yml" 2>/dev/null ||
  fail "$folder/publish.yml" "version-tag-overwrite" "publish.yml must refuse to overwrite an existing vX.Y.Z tag"

# push-image waits for the whole called ci.yml, so a failed e2e or image-smoke job (and a PENDING one) stops the publish.
{ grep -Eq 'uses:[[:space:]]*\./\.github/workflows/ci\.yml' "$folder/publish.yml" && grep -Eq 'needs:[[:space:]]*\[ci\]' "$folder/publish.yml"; } 2>/dev/null ||
  fail "$folder/publish.yml" "publish-without-ci" "publish.yml must call ci.yml and make push-image need it"

if [ "$fails" -gt 0 ]; then
  echo "FAIL: $fails workflow rule(s) broken"
  exit 1
fi
echo "PASS: every workflow rule holds"
exit 0
