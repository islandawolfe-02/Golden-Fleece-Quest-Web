#!/usr/bin/env bash
# Every YAML file under a folder must parse, and be a mapping at the top (a workflow or a dependabot file always is).
# The services repo once had an invalid ci.yml that nothing caught; this reads every file with PyYAML.
# Usage: check-yaml.sh [folder]      (default: .github)
# Each failure prints "FAIL <file>: rule=<name>: <why>". Rules: yaml-parse-error, yaml-not-a-mapping, yaml-none-found.
# GFQ_PYTHON overrides the python command (used by the self-test to stand in for "no PyYAML").
# Exit codes: 0 every file parses; 1 a file is broken or none was found; 2 no such folder; 3 PENDING (PyYAML cannot be imported).
set -u
cd "$(dirname "$0")/.." || exit 2
folder="${1:-.github}"
py="${GFQ_PYTHON:-python3}"
if [ ! -d "$folder" ]; then echo "no folder $folder"; exit 2; fi
# -I: isolated mode, so nothing in the current folder can be imported by accident.
if ! "$py" -I -c 'import yaml' >/dev/null 2>&1; then
  echo "PENDING: PyYAML cannot be imported, so the YAML files were NOT parsed (exit 3 is not a pass)"
  exit 3
fi
mapfile -t files < <(find "$folder" -type f \( -name '*.yml' -o -name '*.yaml' \) | sort)
if [ "${#files[@]}" -eq 0 ]; then
  echo "FAIL $folder: rule=yaml-none-found: no .yml or .yaml file to check"
  exit 1
fi
"$py" -I - "${files[@]}" <<'PY'
import sys
import yaml

failures = 0
for path in sys.argv[1:]:
    try:
        with open(path, encoding="utf-8") as handle:
            document = yaml.safe_load(handle)
    except (yaml.YAMLError, UnicodeDecodeError) as error:
        first_line = str(error).splitlines()[0] if str(error) else "unreadable"
        print(f"FAIL {path}: rule=yaml-parse-error: {first_line}")
        failures += 1
        continue
    if not isinstance(document, dict):
        print(f"FAIL {path}: rule=yaml-not-a-mapping: the top of the file is not a mapping")
        failures += 1
if failures:
    print(f"FAIL: {failures} YAML file(s) broken")
    sys.exit(1)
print(f"PASS: {len(sys.argv) - 1} YAML file(s) parse")
PY
