#!/usr/bin/env bash
# Usage: bash scripts/run-unit-tests.sh
# Runs `npm test` from a TEMPORARY copy of the working tree on the Linux disk (under $HOME), then deletes the copy.
# Why: on the Windows disk (/mnt/c) vitest often hits its fixed 60 s worker-start limit and runs no tests. On the
# Linux disk the same tests start at once. The repo itself never moves; CI runs `npm test` directly.
# Exit code = npm test's own exit code (or 2 for a setup problem). The first lines name the tested commit.
set -u
cd "$(dirname "$0")/.." || exit 2
repo_root=$(pwd)

# Where the temporary copy lives. UNIT_TEST_TMP_ROOT is a seam for the self-test only.
tmp_root="${UNIT_TEST_TMP_ROOT:-$HOME}"
case "$tmp_root" in
  /mnt/*) echo "refusing to run: the temporary copy must not be under /mnt/ (that is the slow Windows disk): $tmp_root"; exit 2 ;;
esac

# Which commit is being tested, and whether the working tree has uncommitted changes.
commit=$(git rev-parse HEAD) || exit 2
if [ -n "$(git status --porcelain)" ]; then commit="$commit (dirty: uncommitted changes are included)"; fi
echo "tested commit: $commit"

temp_dir=$(mktemp -d "$tmp_root/unit-tests.XXXXXX") || exit 2
# ALWAYS delete the copy, even when the tests fail or the script is interrupted.
trap 'rm -rf "$temp_dir"' EXIT
echo "temp dir: $temp_dir"

# Copy the files. node_modules is NOT copied: measured 2026-11-29, copying it took 384 s on /mnt/c, while this copy
# plus `npm ci` takes about 9 s. evidence/ and dist/ are not needed by the tests.
rsync -a --exclude .git --exclude node_modules --exclude evidence --exclude dist \
  --exclude browser-checks/supplied/node_modules "$repo_root/" "$temp_dir/" || { echo "copy failed"; exit 2; }

cd "$temp_dir" || exit 2
if [ -n "${UNIT_TEST_STUB:-}" ]; then
  # Self-test seam: a stub script replaces `npm ci` and `npm test`.
  bash "$UNIT_TEST_STUB"
  test_exit=$?
else
  # npm ci installs exactly what the committed package-lock.json says, and fails if it does not match.
  npm ci --prefer-offline --no-audit --no-fund || { echo "npm ci failed"; exit 2; }
  npm test
  test_exit=$?
fi
echo "npm test exit code: $test_exit"
exit "$test_exit"
