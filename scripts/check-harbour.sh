#!/usr/bin/env bash
# Static check of the harbour edge-proxy folder (plan 9.1). It only READS files: it never builds or runs an image, and it
# never runs nginx, so it is safe on the work laptop. The real proof (smoke-harbour.sh and `nginx -t`) is PENDING until
# CI or the Mac runs it.
# Usage: check-harbour.sh [folder]      (default: harbour)
# Each failure prints "FAIL <file>: rule=<name>: <why>". Rules:
#   file-missing                          Containerfile and nginx.conf.template must exist
#   base-not-pinned-by-digest / base-digest-invalid
#                                         every base image is image@sha256:<64 hex>
#   user-missing / user-is-root / user-not-numeric
#                                         the last stage ends as a numeric non-root user
#   csp-missing / csp-weak / csp-unsafe   a CSP with default-src 'none', script-src 'self', frame-ancestors 'none', no unsafe-* and no *
#   hsts-missing / hsts-too-long / hsts-flags
#                                         HSTS with a short max-age (at most one day), no includeSubDomains, no preload
#   header-missing / header-not-always    nosniff, Referrer-Policy, Permissions-Policy, Cross-Origin-Opener-Policy; every header "always"
#   request-id-not-replaced / request-id-client-value-kept / request-id-response-missing / traceparent-missing
#   api-path-rewrite / api-proxy-missing / api-methods
#                                         /api is proxied with no rewrite and only GET and POST
#   healthz-missing / internal-not-blocked
#   cache-immutable-missing / cache-no-cache-missing
#   tls-protocols / tls-certificate-missing
#   json-error-missing / json-error-code  JSON pages for 429, 413, 502 and 504 with the services' codes
#   limits-missing                        a rate limit and a size limit exist
#   dockerignore-missing / dockerignore-incomplete   the repo root .dockerignore lists what must stay out of the build
#   smoke-skip-reads-as-pass              the smoke script must end PENDING (exit 3) when it skipped a check
#   api-limit-req-missing / add-header-in-location / edge-header-doubles-upstream
#   access-log-request-id                 the JSON access log has the one key requestId (never request_id)
#   entrypoint-set-eu-missing / entrypoint-stray-line   entrypoint.sh has set -eu, and only comments or blank lines before it
#   secure-body-limit / secure-header-filtered / secure-handshake-not-covered
#                                         the encrypted channel (ADR 0019, E3): a body limit of at least 2048 bytes, no filter that
#                                         drops X-Secure-Session or application/vnd.gfq.secure+json, /api/ covers /api/secure/handshake
#   wildcard-outside-allowed-files       0.0.0.0, --host, host: true or a listen setting outside the Containerfile and the template
#   key-file-committed / key-material-committed
# A placeholder (the word TBD in a base image) is not a failure and not a pass: it is PENDING until the network can give the
# real tag and digest. Exit codes: 0 every rule holds; 1 a rule is broken; 3 nothing is broken but something is PENDING.
set -u
cd "$(dirname "$0")/.." || exit 2
folder="${1:-harbour}"
# The repo root: the build context, where .dockerignore lives and where key files must not appear either.
root="$(cd "$folder/.." && pwd)"
fails=0
pendings=0

fail() {
  echo "FAIL $1: rule=$2: $3"
  fails=$((fails + 1))
}

pending() {
  echo "PENDING $1: rule=$2: $3"
  pendings=$((pendings + 1))
}

# Comment lines are dropped first, so a rule is never satisfied (or broken) by a sentence in a comment.
without_comments() { grep -v '^[[:space:]]*#' "$1"; }

# matches <pattern> <text>: extended regex, case-insensitive.
matches() { grep -Eqi -- "$1" <<<"$2"; }

check_bases() {
  local file="$1" text="$2" line image next_word stage_names=" " stage_name
  while IFS= read -r line; do
    read -ra words <<<"$line"
    local index=1
    while [[ "${words[$index]:-}" == --* ]]; do index=$((index + 1)); done
    image="${words[$index]:-}"
    next_word="${words[$((index + 1))]:-}"
    stage_name=""
    if [ "${next_word,,}" = "as" ]; then stage_name="${words[$((index + 2))]:-}"; fi
    if [ "$image" != "scratch" ] && [[ "$stage_names" != *" $image "* ]]; then
      if [[ "$image" == *TBD* ]]; then
        pending "$file" "base-placeholder" "$image has a placeholder; the real tag and digest need the network"
      elif [[ "$image" != *@sha256:* ]]; then
        fail "$file" "base-not-pinned-by-digest" "$image has no @sha256: digest"
      elif ! [[ "${image##*@sha256:}" =~ ^[0-9a-f]{64}$ ]]; then
        fail "$file" "base-digest-invalid" "$image: the digest is not 64 lowercase hex characters"
      fi
    fi
    if [ -n "$stage_name" ]; then stage_names="$stage_names$stage_name "; fi
  done < <(grep -Ei '^FROM ' <<<"$text")
}

check_user() {
  local file="$1" text="$2" user
  user="$(awk 'tolower($1)=="from"{user=""} tolower($1)=="user"{user=$2} END{print user}' <<<"$text")"
  if [ -z "$user" ]; then
    fail "$file" "user-missing" "the last stage never sets USER, so it would run as root"
  elif [[ "$user" == "0" || "$user" == 0:* || "$user" == "root" || "$user" == root:* ]]; then
    fail "$file" "user-is-root" "USER $user"
  elif ! [[ "$user" =~ ^[1-9][0-9]*(:[0-9]+)?$ ]]; then
    fail "$file" "user-not-numeric" "USER $user is a name; use a numeric id"
  fi
}

check_containerfile() {
  local file="$1" text
  # One instruction per line: lines ending in a backslash are joined, comment lines are dropped.
  text="$(sed -e ':a' -e '/\\$/N; s/\\\n//; ta' "$file" | grep -v '^[[:space:]]*#')"
  check_bases "$file" "$text"
  check_user "$file" "$text"
}

# The add_header line for a header name, or nothing.
header_line() { grep -Ei "^[[:space:]]*add_header[[:space:]]+$1[[:space:]]" <<<"$2" | head -n 1; }

check_security_headers() {
  local file="$1" conf="$2" csp hsts max_age name
  csp="$(header_line 'Content-Security-Policy' "$conf")"
  if [ -z "$csp" ]; then
    fail "$file" "csp-missing" "no Content-Security-Policy header"
  else
    matches "default-src 'none'" "$csp" && matches "script-src 'self'" "$csp" && matches "frame-ancestors 'none'" "$csp" ||
      fail "$file" "csp-weak" "the CSP must have default-src 'none', script-src 'self' and frame-ancestors 'none'"
    matches "unsafe-inline|unsafe-eval|[[:space:]]\*[[:space:];\"]" "$csp" && fail "$file" "csp-unsafe" "the CSP allows unsafe-inline, unsafe-eval or a * source"
  fi
  hsts="$(header_line 'Strict-Transport-Security' "$conf")"
  if [ -z "$hsts" ]; then
    fail "$file" "hsts-missing" "no Strict-Transport-Security header"
  else
    max_age="$(grep -Eoi 'max-age=[0-9]+' <<<"$hsts" | head -n 1 | cut -d= -f2)"
    if [ -z "$max_age" ] || [ "$max_age" -gt 86400 ]; then fail "$file" "hsts-too-long" "max-age must be present and at most 86400 seconds (plan: 300)"; fi
    matches "includeSubDomains|preload" "$hsts" && fail "$file" "hsts-flags" "HSTS must not have includeSubDomains or preload (ADR 0005)"
  fi
  for name in X-Content-Type-Options Referrer-Policy Permissions-Policy Cross-Origin-Opener-Policy; do
    if [ -z "$(header_line "$name" "$conf")" ]; then
      fail "$file" "header-missing" "no add_header for $name"
    fi
  done
  if [ -n "$(header_line X-Content-Type-Options "$conf")" ] && ! matches 'X-Content-Type-Options[[:space:]]+"nosniff"' "$conf"; then
    fail "$file" "header-missing" "X-Content-Type-Options must be nosniff"
  fi
  # Without "always" a header is missing from error answers (the 404s and the edge's own 429 and 413).
  if grep -Ei '^[[:space:]]*add_header[[:space:]]' <<<"$conf" | grep -Eqvi '[[:space:]]always;'; then
    fail "$file" "header-not-always" "every add_header needs the always flag"
  fi
}

check_request_id() {
  local file="$1" conf="$2"
  matches 'http_x_request_id' "$conf" && fail "$file" "request-id-client-value-kept" "\$http_x_request_id keeps the id the client sent"
  matches 'proxy_set_header[[:space:]]+X-Request-Id[[:space:]]+\$request_id;' "$conf" ||
    fail "$file" "request-id-not-replaced" "proxy_set_header X-Request-Id \$request_id; is missing"
  matches 'add_header[[:space:]]+X-Request-Id[[:space:]]+\$request_id[[:space:]]+always;' "$conf" ||
    fail "$file" "request-id-response-missing" "add_header X-Request-Id \$request_id always; is missing"
  matches 'proxy_set_header[[:space:]]+traceparent[[:space:]]+\$http_traceparent;' "$conf" ||
    fail "$file" "traceparent-missing" "the traceparent header is not passed to the API"
}

check_api_route() {
  local file="$1" conf="$2" pass_lines
  matches '^[[:space:]]*rewrite[[:space:]]' "$conf" && fail "$file" "api-path-rewrite" "a rewrite directive can change the /api path"
  pass_lines="$(grep -Ei '^[[:space:]]*proxy_pass[[:space:]]' <<<"$conf")"
  if [ -z "$pass_lines" ]; then
    fail "$file" "api-proxy-missing" "there is no proxy_pass"
  elif grep -Eqvi '^[[:space:]]*proxy_pass[[:space:]]+\$\{GAME_API_URL\};[[:space:]]*$' <<<"$pass_lines"; then
    fail "$file" "api-path-rewrite" "proxy_pass must be exactly proxy_pass \${GAME_API_URL}; (a path after it replaces the /api prefix)"
  fi
  matches 'limit_except[[:space:]]+GET[[:space:]]+POST[[:space:]]*\{' "$conf" ||
    fail "$file" "api-methods" "limit_except GET POST { deny all; } is missing, so other methods reach the API"
}

check_locations() {
  local file="$1" conf="$2"
  matches 'location[[:space:]]+=[[:space:]]+/healthz' "$conf" || fail "$file" "healthz-missing" "location = /healthz is missing"
  if ! grep -Ei -A3 'location[[:space:]]+/internal/' <<<"$conf" | grep -Eqi 'return[[:space:]]+(404|403)|deny[[:space:]]+all'; then
    fail "$file" "internal-not-blocked" "location /internal/ must return 404 (or 403)"
  fi
  matches 'immutable' "$conf" || fail "$file" "cache-immutable-missing" "hashed assets need Cache-Control ... immutable"
  matches '"no-cache"' "$conf" || fail "$file" "cache-no-cache-missing" "index.html needs Cache-Control: no-cache"
}

check_tls() {
  local file="$1" conf="$2" protocols
  protocols="$(grep -Ei '^[[:space:]]*ssl_protocols[[:space:]]' <<<"$conf" | head -n 1)"
  if ! matches '^[[:space:]]*ssl_protocols[[:space:]]+TLSv1\.2[[:space:]]+TLSv1\.3;[[:space:]]*$' "$protocols"; then
    fail "$file" "tls-protocols" "ssl_protocols must be exactly TLSv1.2 TLSv1.3"
  fi
  if ! matches '^[[:space:]]*ssl_certificate[[:space:]]+/etc/harbour/tls/tls\.crt;' "$conf" || ! matches '^[[:space:]]*ssl_certificate_key[[:space:]]+/etc/harbour/tls/tls\.key;' "$conf"; then
    fail "$file" "tls-certificate-missing" "the certificate and key must be read from /etc/harbour/tls (a mounted Secret)"
  fi
}

check_errors_limits_log() {
  local file="$1" conf="$2" code log_format
  for code in 429 413 502 504 403; do
    matches "error_page[[:space:]]+$code[[:space:]]" "$conf" || fail "$file" "json-error-missing" "no error_page for $code"
  done
  # Case-sensitive on purpose: the codes are exact strings, and the named locations are called @payload_too_large.
  grep -q '"code":"TOO_MANY_REQUESTS"' <<<"$conf" && grep -q '"code":"PAYLOAD_TOO_LARGE"' <<<"$conf" ||
    fail "$file" "json-error-code" "the 429 and 413 answers must use the services' codes TOO_MANY_REQUESTS and PAYLOAD_TOO_LARGE"
  matches '^[[:space:]]*limit_req_zone[[:space:]]' "$conf" && matches '^[[:space:]]*client_max_body_size[[:space:]]+[1-9]' "$conf" ||
    fail "$file" "limits-missing" "limit_req_zone and a non-zero client_max_body_size (0 means no limit) must both be set"
  # Only the log_format statement counts (the JSON error pages also carry requestId): its lines up to the first ";".
  log_format="$(awk '/log_format/ { on = 1 } on { print } on && /;[[:space:]]*$/ { exit }' <<<"$conf")"
  matches 'log_format[[:space:]]+[a-z_]+[[:space:]]+escape=json' "$log_format" && matches '"requestId":"\$request_id"' "$log_format" && ! matches '"request_id"' "$log_format" ||
    fail "$file" "access-log-request-id" "the JSON access log needs escape=json and the one key requestId (ADR 0009), not request_id"
}

# The lines of every `location` block of the template (nested braces counted), one block after another.
location_blocks() {
  awk '/^[[:space:]]*location[[:space:]]/ { on = 1 } on { print } on { n = gsub(/\{/, "{"); m = gsub(/\}/, "}"); depth += n - m; if (depth <= 0) { on = 0; depth = 0 } }' <<<"$1"
}

check_locations_and_edge_headers() {
  local file="$1" conf="$2" api_block
  # An add_header inside a location would drop every server-level security header for that location.
  if location_blocks "$conf" | grep -Eqi '^[[:space:]]*add_header[[:space:]]'; then
    fail "$file" "add-header-in-location" "an add_header inside a location drops the server-level security headers"
  fi
  api_block="$(awk '/^[[:space:]]*location[[:space:]]+\/api\// { on = 1 } on { print } on { n = gsub(/\{/, "{"); m = gsub(/\}/, "}"); depth += n - m; if (depth <= 0) exit }' <<<"$conf")"
  matches '^[[:space:]]*limit_req[[:space:]]+zone=' "$api_block" ||
    fail "$file" "api-limit-req-missing" "location /api/ has no limit_req (the zone alone limits nothing)"
  # The edge must not add a second copy of a header the service already sends.
  matches '\$status:\$upstream_status' "$conf" && matches '~\^/api/' "$conf" ||
    fail "$file" "edge-header-doubles-upstream" "Retry-After must be set only for an edge-made 429 (map on \$status:\$upstream_status) and Cache-Control not on /api/ answers"
}

# The build context is the repo root, so its .dockerignore decides what `COPY . .` can reach.
check_dockerignore() {
  local ignore="$root/.dockerignore" entry
  if [ ! -f "$ignore" ]; then
    fail "$ignore" "dockerignore-missing" "without a .dockerignore, COPY . . takes node_modules, .git, evidence and .env files into the build"
    return
  fi
  for entry in '**/node_modules' .git .github browser-checks evidence test-results playwright-report dist '.env*' '*.pem' '*.key' \
    AGENTS.md ARCHITECTURE.md INSTRUCTIONS.md 'instructions*.md' Final-notes.md; do
    grep -Fxq -- "$entry" "$ignore" || fail "$ignore" "dockerignore-incomplete" "$entry is not listed"
  done
}

# entrypoint.sh must have set -eu, and before it only the shebang, comments and blank lines (a broken comment once made a
# prose line run as a command).
check_entrypoint() {
  local file="$folder/entrypoint.sh" line
  [ -f "$file" ] || return 0
  if ! grep -qx 'set -eu' "$file"; then fail "$file" "entrypoint-set-eu-missing" "set -eu is missing"; return 0; fi
  while IFS= read -r line; do
    case "$line" in
      "set -eu") return 0 ;;
      "" | "#"*) ;;
      *) fail "$file" "entrypoint-stray-line" "a line that is not a comment comes before set -eu: $line"; return 0 ;;
    esac
  done <"$file"
}

# A skipped check must never read as a pass: the smoke script has to end PENDING with exit 3 when it skipped one.
check_smoke_script() {
  local file="$folder/smoke-harbour.sh"
  [ -f "$file" ] || return
  if ! grep -q 'PENDING smoke-harbour' "$file" || ! grep -q 'exit 3' "$file"; then
    fail "$file" "smoke-skip-reads-as-pass" "a skipped check must end the script as PENDING with exit 3, never PASS"
  fi
  # A Linux CI runner cannot resolve host.docker.internal unless the run line maps it.
  if ! grep -q -- '--add-host=host.docker.internal:host-gateway' "$file"; then
    fail "$file" "smoke-no-add-host" "the docker run line must map host.docker.internal for explicit host URL overrides"
  fi
  if ! without_comments "$file" | grep -qF -- '--network "$network"'; then
    fail "$file" "smoke-network-missing" "harbour must join the composed backend network"
  fi
  # check() runs eval, so the server-supplied values must be validated first.
  if ! grep -qF '^[A-Za-z0-9._-]+$' "$file"; then
    fail "$file" "smoke-eval-unvalidated" "values from the server go into eval strings: validate them against ^[A-Za-z0-9._-]+\$ first"
  fi
  if ! without_comments "$file" | grep -qF 'node tests/harbour/api-smoke.mjs'; then
    fail "$file" "smoke-encrypted-client-missing" "the built edge must be tested with the production encryption client"
  fi
  if ! without_comments "$file" | grep -q -- '--cacert' || ! without_comments "$file" | grep -q 'NODE_EXTRA_CA_CERTS='; then
    fail "$file" "smoke-tls-trust-missing" "curl and the Node client must verify the disposable certificate"
  fi
}

# The smallest body limit the encrypted channel needs: an envelope is a little larger than the plain move.
SECURE_MIN_BODY_BYTES=2048

# The client_max_body_size value in bytes (a k or m suffix is understood), or nothing when it is missing or odd.
body_limit_bytes() {
  local value number unit
  value="$(grep -Ei '^[[:space:]]*client_max_body_size[[:space:]]' <<<"$1" | head -n 1 | awk '{print $2}' | tr -d ';')"
  [[ "$value" =~ ^([0-9]+)([kKmM]?)$ ]] || return 0
  number="${BASH_REMATCH[1]}"
  unit="${BASH_REMATCH[2],,}"
  case "$unit" in
    k) echo $((number * 1024)) ;;
    m) echo $((number * 1024 * 1024)) ;;
    *) echo "$number" ;;
  esac
}

# The edge must let the handshake and the encrypted envelopes through unchanged (ADR 0019, milestone E3).
check_secure_channel() {
  local file="$1" conf="$2" limit
  limit="$(body_limit_bytes "$conf")"
  if [ -z "$limit" ] || [ "$limit" -lt "$SECURE_MIN_BODY_BYTES" ]; then
    fail "$file" "secure-body-limit" "client_max_body_size must be at least $SECURE_MIN_BODY_BYTES bytes, or encrypted moves are cut off"
  fi
  # Anything that looks at, hides or clears the secure header or the content type, or stops headers or the body going on.
  if matches '\$content_type|\$http_content_type|\$http_x_secure_session|x-secure-session|vnd\.gfq\.secure|proxy_hide_header[[:space:]]+content-type|proxy_pass_request_headers[[:space:]]+off|proxy_pass_request_body[[:space:]]+off|more_clear_headers' "$conf"; then
    fail "$file" "secure-header-filtered" "a filter on X-Secure-Session or the secure content type (or headers/body not passed on) would break the encrypted channel"
  fi
  # /api/secure/handshake must fall under the plain /api/ prefix location (rate limit, methods, proxy), with no location of its own.
  if ! matches '^[[:space:]]*location[[:space:]]+/api/[[:space:]]*\{' "$conf" || matches '^[[:space:]]*location[^{]*/api/[^[:space:]{]' "$conf"; then
    fail "$file" "secure-handshake-not-covered" "location /api/ must exist and no other location may match /api/... (the handshake is /api/secure/handshake)"
  fi
}

check_template() {
  local file="$1" conf
  conf="$(without_comments "$file")"
  check_security_headers "$file" "$conf"
  check_request_id "$file" "$conf"
  check_api_route "$file" "$conf"
  check_locations "$file" "$conf"
  check_tls "$file" "$conf"
  check_errors_limits_log "$file" "$conf"
  check_locations_and_edge_headers "$file" "$conf"
  check_secure_channel "$file" "$conf"
}

# The wildcard address and the listen setting belong in the Containerfile and the template, and nowhere else.
check_other_files() {
  local file
  while IFS= read -r file; do
    case "$(basename "$file")" in Containerfile | nginx.conf.template) continue ;; esac
    if without_comments "$file" | grep -Eqi '0\.0\.0\.0|--host|host:[[:space:]]*true|^[[:space:]]*listen[[:space:]]'; then
      fail "$file" "wildcard-outside-allowed-files" "0.0.0.0, --host, host: true or a listen setting is allowed only in the Containerfile and nginx.conf.template"
    fi
  done < <(find "$folder" -type f)
}

check_no_key_material() {
  local file
  while IFS= read -r file; do
    fail "$file" "key-file-committed" "a certificate or key file must never be committed (the Secret is made by hand on the Mac)"
  done < <(find "$root" \( -name node_modules -o -name .git -o -name dist \) -prune -o -type f \( -name '*.pem' -o -name '*.key' -o -name '*.crt' -o -name '*.p12' -o -name '*.pfx' \) -print)
  while IFS= read -r file; do
    fail "$file" "key-material-committed" "the file holds certificate or private key text"
  done < <(grep -rlE --exclude-dir=node_modules --exclude-dir=.git --exclude-dir=dist -- 'BEGIN ([A-Z ]*PRIVATE KEY|CERTIFICATE)' "$root" 2>/dev/null)
}

if [ ! -f "$folder/Containerfile" ]; then fail "$folder/Containerfile" "file-missing" "the Containerfile does not exist"; else check_containerfile "$folder/Containerfile"; fi
if [ ! -f "$folder/nginx.conf.template" ]; then fail "$folder/nginx.conf.template" "file-missing" "the template does not exist"; else check_template "$folder/nginx.conf.template"; fi
check_other_files
check_entrypoint
check_dockerignore
check_smoke_script
check_no_key_material

if [ "$fails" -gt 0 ]; then
  echo "FAIL: $fails rule(s) broken"
  exit 1
fi
if [ "$pendings" -gt 0 ]; then
  echo "PENDING: no rule is broken, $pendings placeholder(s) wait for the network (exit 3 is not a pass); the smoke test and nginx -t are PENDING (CI or the Mac)"
  exit 3
fi
echo "PASS: every harbour rule holds (the smoke test and nginx -t still run in CI or on the Mac)"
exit 0
