#!/usr/bin/env bash
# Usage: bash harbour/smoke-harbour.sh        (CI or the Mac ONLY. Never run on the work laptop: it builds and runs an image.)
# Builds the harbour image, runs it with a THROWAWAY self-signed certificate made here (never committed, never in the
# image) in front of the composed backend, and checks what plan 9.1 promises. Exit 0 = every check passed.
# Settings (environment):
#   CONTAINER_TOOL  docker or podman (default docker)
#   GAME_API_URL    where the container finds the composed game-api (default http://game-api:8080)
#   API_LOG         optional: live game-api log file; otherwise logs are read from the Compose test project
#   HARBOUR_PORT    the port on this machine's loopback address (default 18443)
set -u
cd "$(dirname "$0")/.." || exit 2
tool="${CONTAINER_TOOL:-docker}"
api_url="${GAME_API_URL:-http://game-api:8080}"
port="${HARBOUR_PORT:-18443}"
base="https://127.0.0.1:$port"
image="harbour-smoke:local"
failures=0
skipped=0 # a skipped check is never a pass: any skip ends the script as PENDING (exit 3)

work=$(mktemp -d) || exit 2
container=""
cleanup() {
  local smoke_exit=$?
  if [ -n "$container" ]; then
    if [ "$smoke_exit" -ne 0 ]; then "$tool" logs --tail 40 "$container" >&2; fi
    "$tool" rm -f "$container" >/dev/null 2>&1
  fi
  rm -rf "$work"
}
trap cleanup EXIT

check() {
  local name="$1" condition="$2"
  if eval "$condition"; then echo "OK   $name"; else echo "FAIL $name"; failures=$((failures + 1)); fi
}

# The throwaway certificate: lives in the temp folder only and is removed with it.
mkdir -p "$work/tls" "$work/logs"
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj "/CN=localhost" \
  -addext "subjectAltName=DNS:localhost,IP:127.0.0.1" \
  -keyout "$work/tls/tls.key" -out "$work/tls/tls.crt" >/dev/null 2>&1 || { echo "openssl could not make the throwaway certificate"; exit 2; }
chmod 0444 "$work/tls/tls.key" "$work/tls/tls.crt"
chmod 0777 "$work/logs"

tls_curl() { curl --cacert "$work/tls/tls.crt" --connect-timeout 5 --max-time 15 "$@"; }

# Use the backend's private network: Linux containers cannot reach a host loopback-only port through its gateway.
network=$("$tool" compose -f tests/e2e/compose.yaml config --format json | \
  node -e 'const c=JSON.parse(require("node:fs").readFileSync(0,"utf8")); process.stdout.write(c.networks.default.name);') || exit 2

"$tool" build -f harbour/Containerfile -t "$image" . || { echo "FAIL the image did not build"; exit 1; }
# The same limits as the pod: a read-only root file system, /tmp writable, the Secret and the log folder mounted.
container=$("$tool" run -d --network "$network" --add-host=host.docker.internal:host-gateway --read-only --cap-drop ALL --security-opt no-new-privileges --tmpfs /tmp -p "127.0.0.1:$port:8443" \
  -v "$work/tls:/etc/harbour/tls:ro" -v "$work/logs:/var/log/harbour" \
  -e "GAME_API_URL=$api_url" "$image") || { echo "FAIL the container did not start"; exit 1; }

for _ in $(seq 1 30); do
  if tls_curl -fs "$base/healthz" >/dev/null; then break; fi
  sleep 1
done

# check() runs eval, so a value the server sent is only used after it matches this plain pattern (no quotes, no spaces).
# asset has slashes, so it is checked after its leading /assets/ is removed.
safe_value() {
  if [[ "$2" =~ ^[A-Za-z0-9._-]+$ ]]; then return 0; fi
  echo "FAIL the server sent an unexpected $1, so it is not used in a check"
  exit 1
}

get_headers() { tls_curl -s -D - -o /dev/null "$@"; }
header_of() { grep -i "^$1:" <<<"$2" | head -n 1 | tr -d '\r'; }

page_headers=$(get_headers "$base/")
check "/ serves index.html" "tls_curl -s '$base/' | grep -q 'id=\"root\"'"
check "the CSP header is present" "grep -qi \"^content-security-policy: default-src 'none'\" <<<\"\$page_headers\""
check "the other headers are present" "grep -qi '^x-content-type-options: nosniff' <<<\"\$page_headers\" && grep -qi '^referrer-policy: no-referrer' <<<\"\$page_headers\" && grep -qi '^permissions-policy:' <<<\"\$page_headers\" && grep -qi '^cross-origin-opener-policy: same-origin' <<<\"\$page_headers\""
check "HSTS has a short max-age and no includeSubDomains" "grep -qi '^strict-transport-security: max-age=300\\s*\$' <<<\"\$page_headers\""
check "index.html is no-cache" "grep -qi '^cache-control: no-cache' <<<\"\$page_headers\""
asset=$(tls_curl -s "$base/" | grep -o '/assets/[^"]*' | head -n 1)
safe_value "asset name" "${asset#/assets/}"
check "a hashed asset is immutable" "get_headers '$base$asset' | grep -qi '^cache-control:.*immutable'"
check "/healthz answers 200" "[ \"\$(tls_curl -s -o /dev/null -w '%{http_code}' '$base/healthz')\" = 200 ]"
untrusted_exit=0
curl -fsS --connect-timeout 5 --max-time 15 "$base/healthz" > "$work/untrusted.log" 2>&1 || untrusted_exit=$?
check "the untrusted test certificate is rejected" "[ $untrusted_exit -eq 60 ]"
check "an unknown file is 404" "[ \"\$(tls_curl -s -o /dev/null -w '%{http_code}' '$base/nope.txt')\" = 404 ]"
check "/internal/ is 404" "[ \"\$(tls_curl -s -o /dev/null -w '%{http_code}' '$base/internal/sessions')\" = 404 ]"
check "the process user is not root" "[ \"\$(\"$tool\" exec '$container' id -u)\" != 0 ]"
check "nginx -t passes" "\"$tool\" exec '$container' nginx -t -c /tmp/nginx.conf"

# The production encryption client and a real browser exercise the built TLS edge.
trace_id="0af7651916cd43dd8448eb211c80319c"
api_exit=0
NODE_EXTRA_CA_CERTS="$work/tls/tls.crt" node tests/harbour/api-smoke.mjs "$base" "$work/logs/access.log" "$trace_id" || api_exit=$?
check "encrypted API and built-browser checks pass" "[ $api_exit -eq 0 ]"

# A caller may provide live API logs; the Compose setup can supply them directly.
if [ -z "${API_LOG:-}" ]; then
  API_LOG="$work/game-api.log"
  "$tool" compose -f tests/e2e/compose.yaml logs --no-color game-api > "$API_LOG" 2>&1 || API_LOG=""
fi
if [ -n "$API_LOG" ]; then
  check "traceparent reaches the API" "grep -q '$trace_id' '$API_LOG'"
else
  echo "SKIPPED traceparent reaches the API (set API_LOG to the game-api log file)"
  skipped=$((skipped + 1))
fi

if [ "$failures" -gt 0 ]; then echo "FAIL smoke-harbour ($failures)"; exit 1; fi
if [ "$skipped" -gt 0 ]; then echo "PENDING smoke-harbour: every check that ran passed, but $skipped were skipped; this is not a pass"; exit 3; fi
echo "PASS smoke-harbour"
