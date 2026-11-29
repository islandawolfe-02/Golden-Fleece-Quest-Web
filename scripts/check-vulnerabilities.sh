#!/usr/bin/env bash
# Fails when `npm audit --json` reports a high or critical package. Moderate and low findings are shown as WARN and do not
# fail (plan section 10). A scan that gave no verdict (no network, an npm error, no JSON) is PENDING (exit 3), never a pass.
# Usage: check-vulnerabilities.sh omit-dev|all [recorded-audit.json]
#   omit-dev  the packages that ship (npm audit --omit=dev); all  also the dev tools.
#   With a recorded file, that file is read instead of running npm audit (used by the self-test).
# Exit codes: 0 no high or critical; 1 rule=high-or-critical-vulnerability or rule=file-missing; 2 bad usage; 3 no verdict.
set -u
cd "$(dirname "$0")/.." || exit 2

scope="${1:-}"
case "$scope" in
  omit-dev) audit_flags="--omit=dev" ;;
  all) audit_flags="" ;;
  *) echo "usage: check-vulnerabilities.sh omit-dev|all [recorded-audit.json]"; exit 2 ;;
esac

if [ "$#" -ge 2 ]; then
  if [ ! -f "$2" ]; then
    echo "FAIL $2: rule=file-missing: the recorded audit output does not exist"
    exit 1
  fi
  report="$(cat "$2")"
else
  # npm audit exits non-zero when it finds something, so the JSON is read, not the exit code.
  # shellcheck disable=SC2086 # audit_flags is empty or one flag
  report="$(npm audit --json $audit_flags 2>/dev/null)"
fi

# One line per finding: "SEVERE <name> <severity>", "MILD <name> <severity>", or "NOVERDICT <why>".
verdict="$(node -e '
  let text = "";
  process.stdin.on("data", (chunk) => { text += chunk; });
  process.stdin.on("end", () => {
    let audit;
    try { audit = JSON.parse(text); } catch (error) { console.log("NOVERDICT the output is not JSON"); return; }
    if (audit.error) { console.log("NOVERDICT npm reported an error: " + (audit.error.code || audit.error.summary || "unknown")); return; }
    const counts = audit.metadata && audit.metadata.vulnerabilities;
    if (!counts) { console.log("NOVERDICT the report has no metadata.vulnerabilities"); return; }
    const names = Object.keys(audit.vulnerabilities || {});
    let severe = 0;
    for (const name of names) {
      const severity = audit.vulnerabilities[name].severity;
      if (severity === "high" || severity === "critical") { console.log("SEVERE " + name + " " + severity); severe += 1; }
      else { console.log("MILD " + name + " " + severity); }
    }
    // The counts decide too, so a report that lists no names but counts a high one still fails.
    if (severe === 0 && (counts.high > 0 || counts.critical > 0)) { console.log("SEVERE (unnamed) counted in metadata"); }
  });
' <<<"$report")"

if grep -q '^NOVERDICT' <<<"$verdict"; then
  echo "PENDING: the audit gave no verdict ($(grep '^NOVERDICT' <<<"$verdict" | head -n 1 | cut -d' ' -f2-)); this is not a pass"
  exit 3
fi
if grep -q '^SEVERE' <<<"$verdict"; then
  echo "FAIL: rule=high-or-critical-vulnerability: the audit ($scope) found:"
  grep '^SEVERE' <<<"$verdict" | cut -d' ' -f2-
  exit 1
fi
if grep -q '^MILD' <<<"$verdict"; then
  echo "WARN: lower severity packages (they do not fail the gate):"
  grep '^MILD' <<<"$verdict" | cut -d' ' -f2-
fi
echo "PASS: no high or critical vulnerable package ($scope)"
exit 0
