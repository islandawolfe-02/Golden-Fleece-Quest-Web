#!/usr/bin/env bash
# Usage: bash harbour/smoke-harbour.sh        (CI or the Mac ONLY. Never run on the work laptop: it builds and runs an image.)
# Builds the harbour image, runs it with a THROWAWAY self-signed certificate made here (never committed, never in the
# image) in front of the composed backend, and checks what plan 9.1 promises. Exit 0 = every check passed.
# Settings (environment):
#   CONTAINER_TOOL  docker or podman (default docker)
#   GAME_API_URL    where the container finds the composed game-api (default http://host.docker.internal:5055)
#   API_LOG         optional: the game-api log file; when set, the traceparent check reads it
#   HARBOUR_PORT    the port on this machine's loopback address (default 18443)
set -u
cd "$(dirname "$0")/.." || exit 2
tool="${CONTAINER_TOOL:-docker}"
api_url="${GAME_API_URL:-http://host.docker.internal:5055}"
port="${HARBOUR_PORT:-18443}"
base="https://127.0.0.1:$port"
image="harbour-smoke:local"
failures=0
skipped=0 # a skipped check is never a pass: any skip ends the script as PENDING (exit 3)

work=$(mktemp -d)
container=""
cleanup() {
  if [ -n "$container" ]; then "$tool" rm -f "$container" >/dev/null 2>&1; fi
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
  -keyout "$work/tls/tls.key" -out "$work/tls/tls.crt" >/dev/null 2>&1 || { echo "openssl could not make the throwaway certificate"; exit 2; }
chmod 0444 "$work/tls/tls.key" "$work/tls/tls.crt"
chmod 0777 "$work/logs"

"$tool" build -f harbour/Containerfile -t "$image" . || { echo "FAIL the image did not build"; exit 1; }
# The same limits as the pod: a read-only root file system, /tmp writable, the Secret and the log folder mounted.
container=$("$tool" run -d --add-host=host.docker.internal:host-gateway --read-only --tmpfs /tmp -p "127.0.0.1:$port:8443" \
  -v "$work/tls:/etc/harbour/tls:ro" -v "$work/logs:/var/log/harbour" \
  -e "GAME_API_URL=$api_url" "$image") || { echo "FAIL the container did not start"; exit 1; }

for _ in $(seq 1 30); do
  if curl -fks "$base/healthz" >/dev/null; then break; fi
  sleep 1
done

# check() runs eval, so a value the server sent is only used after it matches this plain pattern (no quotes, no spaces).
# asset has slashes, so it is checked after its leading /assets/ is removed.
safe_value() {
  if [[ "$2" =~ ^[A-Za-z0-9._-]+$ ]]; then return 0; fi
  echo "FAIL the server sent an unexpected $1, so it is not used in a check"
  exit 1
}

get_headers() { curl -ks -D - -o /dev/null "$@"; }
header_of() { grep -i "^$1:" <<<"$2" | head -n 1 | tr -d '\r'; }

page_headers=$(get_headers "$base/")
check "/ serves index.html" "curl -ks '$base/' | grep -q 'id=\"root\"'"
check "the CSP header is present" "grep -qi \"^content-security-policy: default-src 'none'\" <<<\"\$page_headers\""
check "the other headers are present" "grep -qi '^x-content-type-options: nosniff' <<<\"\$page_headers\" && grep -qi '^referrer-policy: no-referrer' <<<\"\$page_headers\" && grep -qi '^permissions-policy:' <<<\"\$page_headers\" && grep -qi '^cross-origin-opener-policy: same-origin' <<<\"\$page_headers\""
check "HSTS has a short max-age and no includeSubDomains" "grep -qi '^strict-transport-security: max-age=300\\s*\$' <<<\"\$page_headers\""
check "index.html is no-cache" "grep -qi '^cache-control: no-cache' <<<\"\$page_headers\""
asset=$(curl -ks "$base/" | grep -o '/assets/[^"]*' | head -n 1)
safe_value "asset name" "${asset#/assets/}"
check "a hashed asset is immutable" "get_headers '$base$asset' | grep -qi '^cache-control:.*immutable'"
check "/healthz answers 200" "[ \"\$(curl -ks -o /dev/null -w '%{http_code}' '$base/healthz')\" = 200 ]"
check "an unknown file is 404" "[ \"\$(curl -ks -o /dev/null -w '%{http_code}' '$base/nope.txt')\" = 404 ]"
check "/internal/ is 404" "[ \"\$(curl -ks -o /dev/null -w '%{http_code}' '$base/internal/sessions')\" = 404 ]"
check "the process user is not root" "[ \"\$(\"$tool\" exec '$container' id -u)\" != 0 ]"
check "nginx -t passes" "\"$tool\" exec '$container' nginx -t -c /tmp/nginx.conf"

# /api: proxied with no path rewrite, and the request id is replaced.
created=$(curl -ks -D "$work/created.headers" -X POST -H 'Content-Type: application/json' -H 'X-Request-Id: spoofed-by-client' \
  -d '{"boardId":"reference"}' "$base/api/sessions")
session_id=$(grep -o '"sessionId":"[^"]*"' <<<"$created" | head -n 1 | cut -d'"' -f4)
safe_value "session id" "$session_id"
check "/api/sessions proxies without a rewrite (201 and an id)" "grep -q ' 201' '$work/created.headers' && [ -n '$session_id' ]"
edge_id=$(grep -i '^x-request-id:' "$work/created.headers" | head -n 1 | cut -d' ' -f2 | tr -d '\r')
safe_value "request id" "$edge_id"
check "a client-sent X-Request-Id is replaced" "[ -n '$edge_id' ] && [ '$edge_id' != 'spoofed-by-client' ]"
sleep 1 # the access log line is written when the request ends
check "the id the client got is in the JSON access log" "grep -q '\"requestId\":\"$edge_id\"' '$work/logs/access.log'"
if [ -n "${API_LOG:-}" ]; then
  trace_id="0af7651916cd43dd8448eb211c80319c"
  curl -ks -H "traceparent: 00-$trace_id-b7ad6b7169203331-01" "$base/api/sessions/$session_id" >/dev/null
  sleep 1
  check "traceparent reaches the API" "grep -q '$trace_id' '$API_LOG'"
else
  echo "SKIPPED traceparent reaches the API (set API_LOG to the game-api log file)"
  skipped=$((skipped + 1))
fi

# Refusals from the edge are JSON, and the stored session is the same after each one.
before=$(curl -ks "$base/api/sessions/$session_id")
big=$(head -c 2000 /dev/zero | tr '\0' 'x')
too_large=$(curl -ks -w '\n%{http_code}' -X POST -H 'Content-Type: application/json' -d "{\"pad\":\"$big\"}" "$base/api/sessions")
check "an oversized body gives 413 JSON" "[ \"\$(tail -n 1 <<<\"\$too_large\")\" = 413 ] && grep -q 'PAYLOAD_TOO_LARGE' <<<\"\$too_large\""
check "the stored session is unchanged after the 413" "[ \"\$(curl -ks '$base/api/sessions/$session_id')\" = \"\$before\" ]"
burst_dir="$work/burst"
mkdir -p "$burst_dir"
for index in $(seq 1 80); do
  curl -ks -D "$burst_dir/$index.headers" -o "$burst_dir/$index.body" "$base/api/sessions/$session_id" &
done
wait
limited=$(grep -l ' 429' "$burst_dir"/*.headers 2>/dev/null | head -n 1)
check "a burst gives 429 JSON with Retry-After and X-Request-Id" "[ -n '$limited' ] && grep -qi '^retry-after:' '$limited' && grep -qi '^x-request-id:' '$limited' && grep -q 'TOO_MANY_REQUESTS' '${limited%.headers}.body'"
sleep 2 # let the rate window pass before the last read
check "the stored session is unchanged after the 429s" "[ \"\$(curl -ks '$base/api/sessions/$session_id')\" = \"\$before\" ]"

if [ "$failures" -gt 0 ]; then echo "FAIL smoke-harbour ($failures)"; exit 1; fi
if [ "$skipped" -gt 0 ]; then echo "PENDING smoke-harbour: every check that ran passed, but $skipped were skipped; this is not a pass"; exit 3; fi
echo "PASS smoke-harbour"
