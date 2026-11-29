#!/usr/bin/env bash
# Usage: bash evidence/step-07-run-gate.sh <label> <parent sha> <command...>
# Helper for step 7: runs one command, keeps its last 80 output lines and exit code in evidence/step-07-<label>.txt.
# Never overwrites: a second run with the same label stops.
cd "$(dirname "$0")/.." || exit 2
label="$1"; parent="$2"; shift 2
out="evidence/step-07-$label.txt"
if [ -e "$out" ]; then echo "refusing to overwrite $out"; exit 2; fi
{
  echo "executed on work laptop (WSL, $(date -u +%F)); parent SHA $parent; command: $*"
  "$@" 2>&1 | tail -80
  echo "EXIT=${PIPESTATUS[0]}"
} > "$out"
tail -4 "$out"
