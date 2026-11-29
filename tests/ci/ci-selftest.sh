#!/usr/bin/env bash
# Usage: bash tests/ci/ci-selftest.sh
# Proves the CI guard scripts fail for each broken rule (a gate that never failed is not evidence):
#   scripts/check-actions-pinned.sh, scripts/check-no-attribution.sh, scripts/check-vulnerabilities.sh, scripts/check-workflows.sh.
# Fixtures: tests/ci/fixtures/ (tiny workflow files and recorded `npm audit --json` outputs with an INVENTED package name; no
# vulnerable package is ever downloaded or installed). The real workflows are copied to a temp folder and broken one rule at a time.
# Nothing is built, pushed or contacted, and nothing in the repo is touched.
set -u
cd "$(dirname "$0")/../.." || exit 2
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
failures=0

# expect <name> <exit> <rule or -> <command...>: the command must exit as given and, if a rule is named, print rule=<rule>.
expect() {
  local name=$1 want=$2 rule=$3 output status
  shift 3
  output=$("$@" 2>&1)
  status=$?
  if [ "$status" -eq "$want" ] && { [ "$rule" = "-" ] || grep -q "rule=$rule" <<<"$output"; }; then
    echo "OK   $name"
  else
    echo "FAIL $name (expected exit $want and rule $rule, got exit $status)"
    failures=$((failures + 1))
  fi
}

actions=tests/ci/fixtures/actions
audit=tests/ci/fixtures/audit

# check-actions-pinned.sh: only a 40-character lowercase hex SHA passes; a placeholder is PENDING (exit 3), never a pass.
expect "a SHA pin with a version comment passes" 0 - bash scripts/check-actions-pinned.sh $actions/pinned.yml
expect "a SHA pin with no comment passes" 0 - bash scripts/check-actions-pinned.sh $actions/pinned-with-comment-only-after.yml
expect "a local action passes" 0 - bash scripts/check-actions-pinned.sh $actions/local-action.yml
expect "a tag pin fails" 1 action-not-pinned-to-sha bash scripts/check-actions-pinned.sh $actions/tag-pinned.yml
expect "a branch pin fails" 1 action-not-pinned-to-sha bash scripts/check-actions-pinned.sh $actions/branch-pinned.yml
expect "a short SHA fails" 1 action-not-pinned-to-sha bash scripts/check-actions-pinned.sh $actions/short-sha.yml
expect "an uppercase SHA fails" 1 action-not-pinned-to-sha bash scripts/check-actions-pinned.sh $actions/uppercase-sha.yml
expect "a placeholder is PENDING (exit 3)" 3 action-pin-placeholder bash scripts/check-actions-pinned.sh $actions/placeholder.yml
expect "a tag pin beside a placeholder still fails" 1 action-not-pinned-to-sha bash scripts/check-actions-pinned.sh $actions/placeholder.yml $actions/tag-pinned.yml
expect "a missing workflow file fails" 1 file-missing bash scripts/check-actions-pinned.sh $actions/does-not-exist.yml

# check-vulnerabilities.sh: high and critical fail; moderate warns; no verdict is PENDING (exit 3).
expect "a high finding fails" 1 high-or-critical-vulnerability bash scripts/check-vulnerabilities.sh omit-dev $audit/high.json
expect "a critical finding fails" 1 high-or-critical-vulnerability bash scripts/check-vulnerabilities.sh all $audit/critical.json
expect "a high count with no names still fails" 1 high-or-critical-vulnerability bash scripts/check-vulnerabilities.sh omit-dev $audit/counted-but-unnamed.json
expect "a moderate finding passes with a warning" 0 - bash scripts/check-vulnerabilities.sh omit-dev $audit/moderate.json
expect "a clean report passes" 0 - bash scripts/check-vulnerabilities.sh all $audit/clean.json
expect "a network error is PENDING (exit 3)" 3 - bash scripts/check-vulnerabilities.sh omit-dev $audit/network-error.json
expect "an empty output is PENDING (exit 3)" 3 - bash scripts/check-vulnerabilities.sh omit-dev $audit/empty.json
expect "output that is not JSON is PENDING (exit 3)" 3 - bash scripts/check-vulnerabilities.sh omit-dev $audit/garbage.json
expect "a missing recorded file fails" 1 file-missing bash scripts/check-vulnerabilities.sh omit-dev $audit/does-not-exist.json
expect "an unknown scope is a usage error" 2 - bash scripts/check-vulnerabilities.sh everything $audit/clean.json

# check-no-attribution.sh: runs on a throwaway repository, one commit per case. The attribution words are built from two
# halves here too, so this file is never a match for a scan of the repository text.
co_trailer="Co-Authored""-By: Some Name <name@example.invalid>"
gen_line="Generated"" with [Some Tool](https://example.invalid)"
commit_message() {
  local repo
  repo=$(mktemp -d "$work/repo.XXXXXX")
  git -C "$repo" init -q -b main
  git -C "$repo" -c user.name=tester -c user.email=tester@example.invalid commit -q --allow-empty -m "$1"
  echo "$repo"
}
check_message() { GFQ_REPO="$1" bash scripts/check-no-attribution.sh HEAD; }
repo=$(commit_message $'feat: a plain change\n\nboard generated with a fixed seed')
expect "a sentence with 'generated with' in the middle passes" 0 - check_message "$repo"
repo=$(commit_message $'feat: x\n\nthe co-authored-by: words inside a sentence are fine')
expect "the trailer words in the middle of a line pass" 0 - check_message "$repo"
repo=$(commit_message "feat: x"$'\n\n'"$co_trailer")
expect "a co-author trailer fails" 1 attribution-in-commit-message check_message "$repo"
repo=$(commit_message "feat: x"$'\n\n'"$(tr 'A-Z' 'a-z' <<<"$co_trailer")")
expect "a lower-case co-author trailer fails" 1 attribution-in-commit-message check_message "$repo"
repo=$(commit_message "feat: x"$'\n\n'"   $co_trailer")
expect "an indented co-author trailer fails" 1 attribution-in-commit-message check_message "$repo"
repo=$(commit_message "feat: x"$'\n\n'"$gen_line")
expect "a 'generated with' line fails" 1 attribution-in-commit-message check_message "$repo"
repo=$(commit_message "feat: x"$'\n\n'"- $gen_line")
expect "a bulleted 'generated with' line fails" 1 attribution-in-commit-message check_message "$repo"
expect "a revision range git cannot read fails" 1 git-log-failed env GFQ_REPO="$repo" bash scripts/check-no-attribution.sh no-such-range..HEAD
expect "no argument is a usage error" 2 - bash scripts/check-no-attribution.sh

# check-workflows.sh: the real workflows pass, and each rule fails when broken in a temp copy.
broken() { # broken <file> <sed expression>: a fresh copy of the workflows with one change; prints the folder
  local dir
  dir=$(mktemp -d "$work/wf.XXXXXX") && cp .github/workflows/*.yml "$dir/"
  sed -i "$2" "$dir/$1" || echo "the test itself: sed failed on $1" >&2
  echo "$dir"
}
expect "the real workflows pass every workflow rule" 0 - bash scripts/check-workflows.sh .github/workflows
dir=$(broken ci.yml '0,/^permissions:/s//xpermissions:/')
expect "a workflow with no top-level permissions fails" 1 permissions-missing bash scripts/check-workflows.sh "$dir"
dir=$(broken ci.yml 's/^  pull_request:/  pull_request_target:/')
expect "pull_request_target fails" 1 pull-request-target bash scripts/check-workflows.sh "$dir"
dir=$(broken ci.yml '0,/run: |/s//&\n          echo "${{ github.event.pull_request.title }}"/')
expect "a github expression inside a run: line fails" 1 expression-in-run bash scripts/check-workflows.sh "$dir"
dir=$(broken publish.yml 's/secrets.GITHUB_TOKEN/secrets.DEPLOY_TOKEN/')
expect "a secret other than GITHUB_TOKEN fails" 1 other-secret bash scripts/check-workflows.sh "$dir"
dir=$(broken publish.yml 's/^    environment: release/    # no environment/')
expect "publish without the release environment fails" 1 release-environment-missing bash scripts/check-workflows.sh "$dir"
dir=$(broken rollback.yml 's/^    environment: release/    # no environment/')
expect "rollback without the release environment fails" 1 release-environment-missing bash scripts/check-workflows.sh "$dir"
dir=$(broken rollback.yml 's/group: release-tag/group: something-else/')
expect "rollback outside the shared release-tag queue fails" 1 release-concurrency-missing bash scripts/check-workflows.sh "$dir"
dir=$(broken publish.yml 's/group: release-tag/group: something-else/')
expect "publish outside the shared release-tag queue fails" 1 release-concurrency-missing bash scripts/check-workflows.sh "$dir"
dir=$(broken ci.yml 's/contents: read/contents: read\n  packages: write/')
expect "ci.yml with packages: write fails" 1 write-permission-outside-release bash scripts/check-workflows.sh "$dir"
dir=$(broken ci.yml 's/^jobs:/jobs:\n  deploy:\n    runs-on: ubuntu-latest\n    steps:\n      - run: kubectl apply -f x/')
expect "a deploy command in a workflow fails" 1 deploy-command bash scripts/check-workflows.sh "$dir"
dir=$(broken ci.yml 's/hint_mode: \[success, validation, timeout\]/hint_mode: [success]/')
expect "the e2e matrix without all three hint modes fails" 1 hint-mode-matrix bash scripts/check-workflows.sh "$dir"
dir=$(broken ci.yml 's/^  push:/  pull_request_review:/')
expect "ci.yml that does not run on push fails" 1 attribution-check-not-on-push bash scripts/check-workflows.sh "$dir"
dir=$(broken publish.yml 's/refusing: \${IMAGE}:\${RELEASE_TAG} already exists/ok/')
expect "publish that may overwrite an existing version tag fails" 1 version-tag-overwrite bash scripts/check-workflows.sh "$dir"

if [ "$failures" -gt 0 ]; then echo "FAIL ci-selftest ($failures)"; exit 1; fi
echo "PASS ci-selftest"
