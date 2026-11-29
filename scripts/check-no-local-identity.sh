#!/usr/bin/env bash
# No tracked text file may carry a local user path or the name of a build tool:
#   local-user-path   a Windows user path (a drive letter, then Users and a name), /Users/<name> or /home/<name>; a <placeholder> such as
#                     /home/<wsl-user> is fine
#   tool-name         the name of a build agent, or of an AI tool or its maker (owner rule: no tool names in repo files)
# The patterns are built from two halves, so this file is never a match for its own scan.
# Usage: check-no-local-identity.sh [repository folder]      (default: this repository)
# Each failure prints "FAIL <file>: rule=<name>: <why>". Exit codes: 0 clean; 1 a rule is broken; 2 no such repository.
set -u
root="${1:-$(cd "$(dirname "$0")/.." && pwd)}"
if ! git -C "$root" rev-parse --git-dir >/dev/null 2>&1; then echo "no git repository at $root"; exit 2; fi

path_pattern="[A-Za-z]:[/\\]+Us""ers[/\\]+[^<]|/Us""ers/[^<]|/ho""me/[^<]"
agent_words="plan-archi""tect|frontend-co""der|backend-co""der|gitops-co""der|checklist-ke""eper|resume-ke""eper|acceptance-che""cker|send-to-""mac"
tool_pattern="$agent_words|cla""ude|anthro""pic"
fails=0

# git ls-files, not find: only tracked files count. grep -I skips binary files (the PNG screenshots).
report() { # report <rule> <why> <pattern>
  local file
  while IFS= read -r file; do
    echo "FAIL $file: rule=$1: $2"
    fails=$((fails + 1))
  done < <(git -C "$root" ls-files -z | (cd "$root" && xargs -0 grep -lIiE -- "$3" 2>/dev/null))
}
report local-user-path "a local user path (use a <placeholder>)" "$path_pattern"
report tool-name "a build-agent or AI tool name" "$tool_pattern"

if [ "$fails" -gt 0 ]; then echo "FAIL: $fails file(s) carry a local identity or a tool name"; exit 1; fi
echo "PASS: no tracked text file has a local user path or a tool name"
exit 0
