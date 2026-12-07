#!/usr/bin/env bash
# Usage: bash tests/e2e/check-harbour-selftest.sh
# Proves scripts/check-harbour.sh fails for each broken rule. Each case copies the real harbour folder to a temp dir,
# breaks ONE thing, and expects exit 1 with the named rule in the output. Also proves the folder as it is has no broken
# rule, and that replacing a real digest with a placeholder is PENDING rather than a pass.
# Nothing is built or run, and nothing in the repo is touched.
set -u
cd "$(dirname "$0")/../.." || exit 2
checker="scripts/check-harbour.sh"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
failures=0

# fresh_copy: a new copy of the real folder; prints its path. (mktemp, not a counter: this runs in a subshell.)
# The case folder stands for the repo root: it holds harbour/ and the root .dockerignore, so root-level rules can be broken too.
fresh_copy() {
  local root
  root=$(mktemp -d "$work/case.XXXXXX") && mkdir "$root/harbour" && cp -r harbour/. "$root/harbour" && cp .dockerignore "$root/.dockerignore"
  echo "$root/harbour"
}

# expect_rule <name> <rule> <folder>: the checker must exit 1 and print rule=<rule>.
expect_rule() {
  local name=$1 rule=$2 dir=$3 output status
  output=$(bash "$checker" "$dir" 2>&1)
  status=$?
  if [ "$status" -eq 1 ] && grep -q "rule=$rule:" <<<"$output"; then
    echo "OK   $name"
  else
    echo "FAIL $name (expected exit 1 and rule=$rule, got exit $status)"
    failures=$((failures + 1))
  fi
}

# expect_exit <name> <exit> <folder>
expect_exit() {
  local name=$1 expected=$2 dir=$3 status
  bash "$checker" "$dir" >/dev/null 2>&1
  status=$?
  if [ "$status" -eq "$expected" ]; then echo "OK   $name"; else echo "FAIL $name (expected exit $expected, got exit $status)"; failures=$((failures + 1)); fi
}

# break_file <file> <sed expression>: one change in the copy made by fresh_copy.
break_file() {
  sed -i "$2" "$1" || { echo "FAIL the test itself: sed failed on $1"; failures=$((failures + 1)); }
}

# The real folder passes; a placeholder remains PENDING (exit 3), never a pass.
expect_exit "the real pinned folder passes" 0 harbour
dir=$(fresh_copy)
break_file "$dir/Containerfile" 's|@sha256:[0-9a-f]\{64\}|@sha256:TBD-blocked-network|g'
expect_exit "a base digest placeholder is pending" 3 "$dir"

# Containerfile rules.
dir=$(fresh_copy); break_file "$dir/Containerfile" '/^USER /d'
expect_rule "no USER line" user-missing "$dir"
dir=$(fresh_copy); break_file "$dir/Containerfile" 's/^USER .*/USER root/'
expect_rule "USER root" user-is-root "$dir"
dir=$(fresh_copy); break_file "$dir/Containerfile" 's/^USER .*/USER 0/'
expect_rule "USER 0" user-is-root "$dir"
dir=$(fresh_copy); break_file "$dir/Containerfile" 's/^USER .*/USER nginx/'
expect_rule "USER by name" user-not-numeric "$dir"
dir=$(fresh_copy); break_file "$dir/Containerfile" '/^FROM [^ ]*$/s|@sha256:[0-9a-f]\{64\}||'
expect_rule "a base image with no digest" base-not-pinned-by-digest "$dir"
dir=$(fresh_copy); break_file "$dir/Containerfile" '/^FROM [^ ]*$/s|@sha256:[0-9a-f]\{64\}|@sha256:abc|'
expect_rule "a digest that is not 64 hex characters" base-digest-invalid "$dir"

# Header rules.
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" '/add_header Content-Security-Policy/d'
expect_rule "no CSP" csp-missing "$dir"
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" "s/script-src 'self'/script-src 'self' 'unsafe-inline'/"
expect_rule "CSP with unsafe-inline" csp-unsafe "$dir"
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" "s/frame-ancestors 'none'; //"
expect_rule "CSP without frame-ancestors" csp-weak "$dir"
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" '/add_header Strict-Transport-Security/d'
expect_rule "no HSTS" hsts-missing "$dir"
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" 's/max-age=300/max-age=63072000/'
expect_rule "HSTS for two years" hsts-too-long "$dir"
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" 's/max-age=300"/max-age=300; includeSubDomains; preload"/'
expect_rule "HSTS with includeSubDomains and preload" hsts-flags "$dir"
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" '/add_header X-Content-Type-Options/d'
expect_rule "no nosniff" header-missing "$dir"
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" '/add_header Referrer-Policy/d'
expect_rule "no Referrer-Policy" header-missing "$dir"
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" '/add_header Permissions-Policy/d'
expect_rule "no Permissions-Policy" header-missing "$dir"
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" '/add_header Cross-Origin-Opener-Policy/d'
expect_rule "no Cross-Origin-Opener-Policy" header-missing "$dir"
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" 's/ always;/;/'
expect_rule "headers without always (missing on error answers)" header-not-always "$dir"

# Request id rules.
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" 's/proxy_set_header X-Request-Id \$request_id;/proxy_set_header X-Request-Id $http_x_request_id;/'
expect_rule "a client-sent X-Request-Id is kept" request-id-client-value-kept "$dir"
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" '/proxy_set_header X-Request-Id/d'
expect_rule "X-Request-Id is not set for the API" request-id-not-replaced "$dir"
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" '/add_header X-Request-Id/d'
expect_rule "X-Request-Id is not on the answer" request-id-response-missing "$dir"
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" '/proxy_set_header traceparent/d'
expect_rule "traceparent is not passed" traceparent-missing "$dir"

# Path rules.
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" 's|^\( *\)proxy_pass .*|&\n\1rewrite ^/api/(.*)$ /$1 break;|'
expect_rule "a rewrite directive" api-path-rewrite "$dir"
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" 's|proxy_pass ${GAME_API_URL};|proxy_pass ${GAME_API_URL}/;|'
expect_rule "proxy_pass with a path (strips /api)" api-path-rewrite "$dir"
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" '/proxy_pass /d'
expect_rule "no proxy_pass" api-proxy-missing "$dir"
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" 's|limit_except GET POST|limit_except GET|'
expect_rule "POST not allowed on /api" api-methods "$dir"
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" '/limit_except GET POST/,/}/d'
expect_rule "every method allowed on /api" api-methods "$dir"
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" 's|location = /healthz|location = /ping|'
expect_rule "no /healthz" healthz-missing "$dir"
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" '/location \/internal\//,/}/d'
expect_rule "/internal/ not blocked" internal-not-blocked "$dir"
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" 's|return 404;|return 200;|'
expect_rule "/internal/ answers 200" internal-not-blocked "$dir"

# Cache, TLS, errors, limits and the log.
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" 's/, immutable//'
expect_rule "hashed assets not immutable" cache-immutable-missing "$dir"
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" 's/"no-cache"/"max-age=3600"/'
expect_rule "index.html not no-cache" cache-no-cache-missing "$dir"
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" 's/ssl_protocols TLSv1.2 TLSv1.3;/ssl_protocols TLSv1 TLSv1.1 TLSv1.2;/'
expect_rule "old TLS versions" tls-protocols "$dir"
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" '/ssl_certificate /d'
expect_rule "no certificate path" tls-certificate-missing "$dir"
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" '/error_page 429/d'
expect_rule "no JSON page for 429" json-error-missing "$dir"
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" '/error_page 504/d'
expect_rule "no JSON page for 504" json-error-missing "$dir"
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" 's/PAYLOAD_TOO_LARGE/TOO_BIG/'
expect_rule "the 413 code is not the services' code" json-error-code "$dir"
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" '/limit_req_zone/d'
expect_rule "no rate limit" limits-missing "$dir"
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" '/client_max_body_size/d'
expect_rule "no size limit" limits-missing "$dir"
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" 's/"requestId":"\$request_id",//'
expect_rule "the access log has no requestId" access-log-request-id "$dir"
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" 's/{"time":/{"request_id":"$request_id","time":/'
expect_rule "the access log also writes the second key request_id" access-log-request-id "$dir"

# Build context: a .dockerignore keeps the host's node_modules, .git, evidence and secrets out of `COPY . .`.
dir=$(fresh_copy); rm "$dir/../.dockerignore"
expect_rule "no .dockerignore" dockerignore-missing "$dir"
dir=$(fresh_copy); grep -v '^\.env' "$dir/../.dockerignore" > "$dir/../di.tmp"; mv "$dir/../di.tmp" "$dir/../.dockerignore"
expect_rule ".dockerignore does not list .env files" dockerignore-incomplete "$dir"

dir=$(fresh_copy); grep -v '^\*\*/node_modules' "$dir/../.dockerignore" > "$dir/../di.tmp"; mv "$dir/../di.tmp" "$dir/../.dockerignore"
expect_rule ".dockerignore does not list **/node_modules (a nested one would be copied)" dockerignore-incomplete "$dir"
dir=$(fresh_copy); grep -v '^\.github' "$dir/../.dockerignore" > "$dir/../di.tmp"; mv "$dir/../di.tmp" "$dir/../.dockerignore"
expect_rule ".dockerignore does not list .github" dockerignore-incomplete "$dir"
dir=$(fresh_copy); grep -v '^browser-checks' "$dir/../.dockerignore" > "$dir/../di.tmp"; mv "$dir/../di.tmp" "$dir/../.dockerignore"
expect_rule ".dockerignore does not list browser-checks" dockerignore-incomplete "$dir"

for entry in AGENTS.md ARCHITECTURE.md INSTRUCTIONS.md 'instructions*.md' Final-notes.md; do
  dir=$(fresh_copy)
  grep -Fxv "$entry" "$dir/../.dockerignore" > "$dir/../di.tmp"
  mv "$dir/../di.tmp" "$dir/../.dockerignore"
  expect_rule "build context must exclude $entry" dockerignore-incomplete "$dir"
done

# The smoke script: a skipped check must end as PENDING (exit 3), never PASS.
dir=$(fresh_copy); break_file "$dir/smoke-harbour.sh" 's/--add-host=host.docker.internal:host-gateway//'
expect_rule "the smoke run line has no --add-host for host.docker.internal" smoke-no-add-host "$dir"
dir=$(fresh_copy); break_file "$dir/smoke-harbour.sh" 's/--network "\$network"//'
expect_rule "the smoke run line has no composed backend network" smoke-network-missing "$dir"
dir=$(fresh_copy); break_file "$dir/smoke-harbour.sh" 's/\^\[A-Za-z0-9\._-\]+\$/x/'
expect_rule "the smoke script does not validate the values it puts into eval" smoke-eval-unvalidated "$dir"
dir=$(fresh_copy); break_file "$dir/smoke-harbour.sh" '/exit 3/d'
expect_rule "the smoke script has no PENDING exit for a skipped check" smoke-skip-reads-as-pass "$dir"
dir=$(fresh_copy); break_file "$dir/smoke-harbour.sh" '/node tests\/harbour\/api-smoke.mjs/d'
expect_rule "the smoke script omits the encrypted client" smoke-encrypted-client-missing "$dir"
dir=$(fresh_copy); break_file "$dir/smoke-harbour.sh" 's/--cacert/--insecure/g'
expect_rule "the smoke script does not verify the temporary certificate" smoke-tls-trust-missing "$dir"
dir=$(fresh_copy); break_file "$dir/smoke-harbour.sh" 's/NODE_EXTRA_CA_CERTS/IGNORED_CA_CERTS/g'
expect_rule "the Node client does not trust the temporary certificate" smoke-tls-trust-missing "$dir"

# The entrypoint refuses a GAME_API_URL that is not scheme://host[:port] with no path (a path would rewrite /api).
# It runs the real entrypoint: a refusal prints "scheme://host" and exits 2 before any file is touched. (An accepted URL goes
# on to read /etc/harbour, which does not exist here, so it stops later with a different message: that is fine for this test.)
expect_entrypoint() {
  local name=$1 url=$2 want_refused=$3 status output
  output=$(GAME_API_URL="$url" sh harbour/entrypoint.sh 2>&1)
  status=$?
  if { [ "$want_refused" = yes ] && [ "$status" -eq 2 ] && grep -q 'scheme://host' <<<"$output"; } ||
    { [ "$want_refused" = no ] && ! grep -q 'scheme://host' <<<"$output"; }; then
    echo "OK   $name"
  else
    echo "FAIL $name (entrypoint exit $status)"
    failures=$((failures + 1))
  fi
}
expect_entrypoint "entrypoint refuses a URL with a path" "http://game-api:8080/api" yes
expect_entrypoint "entrypoint refuses a URL with a trailing slash" "http://game-api:8080/" yes
expect_entrypoint "entrypoint refuses a URL with no scheme" "game-api:8080" yes
expect_entrypoint "entrypoint refuses a URL with a space" "http://game-api:8080 evil" yes
expect_entrypoint "entrypoint refuses a URL with a second line" $'http://game-api:8080\nevil' yes
expect_entrypoint "entrypoint accepts scheme://host:port" "http://game-api.gf-backend.svc.cluster.local:8080" no

# The entrypoint's own shape: set -eu comes first, and only comments or blank lines may sit before it (a broken comment once
# turned a prose line into a command).
dir=$(fresh_copy); break_file "$dir/entrypoint.sh" '0,/^set -eu/s//envsubst, and the result goes to tmp\nset -eu/'
expect_rule "a prose line before set -eu in the entrypoint" entrypoint-stray-line "$dir"
dir=$(fresh_copy); break_file "$dir/entrypoint.sh" '/^set -eu/d'
expect_rule "no set -eu in the entrypoint" entrypoint-set-eu-missing "$dir"

# Edge headers must not double the service's own: Retry-After only on an edge-made 429, Cache-Control not on /api.
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" 's/\$status:\$upstream_status/$status/'
expect_rule "Retry-After is added to every 429, even the service's own" edge-header-doubles-upstream "$dir"
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" '/~\^\/api\//d'
expect_rule "Cache-Control is added to /api answers too" edge-header-doubles-upstream "$dir"

# A refused method gets a JSON 403, not NGINX's HTML page.
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" '/error_page 403/d'
expect_rule "no JSON page for 403" json-error-missing "$dir"

# Limits and the headers inside locations.
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" '/limit_req zone=/d'
expect_rule "no limit_req inside location /api/" api-limit-req-missing "$dir"
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" '/location = \/healthz {/a\            add_header X-Test 1;'
expect_rule "an add_header inside a location drops the server headers" add-header-in-location "$dir"
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" 's/client_max_body_size 2048;/client_max_body_size 0;/'
expect_rule "client_max_body_size 0 (no limit)" limits-missing "$dir"

# The encrypted channel (ADR 0019, milestone E3): the edge must let the handshake and the secure envelopes through.
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" 's/client_max_body_size [0-9]*;/client_max_body_size 1000;/'
expect_rule "a body limit under 2 KB drops encrypted moves" secure-body-limit "$dir"
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" 's/client_max_body_size [0-9]*;/client_max_body_size 1k;/'
expect_rule "a 1k body limit is under 2 KB" secure-body-limit "$dir"
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" 's/client_max_body_size [0-9]*;/client_max_body_size 2k;/'
expect_exit "a 2k body limit is allowed" 0 "$dir"
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" '/proxy_hide_header X-Request-Id;/a\            proxy_hide_header X-Secure-Session;'
expect_rule "the secure session header is hidden" secure-header-filtered "$dir"
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" '/proxy_hide_header X-Request-Id;/a\            if ($content_type != "application/json") { return 415; }'
expect_rule "a content-type filter drops the secure content type" secure-header-filtered "$dir"
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" '/proxy_hide_header X-Request-Id;/a\            proxy_pass_request_headers off;'
expect_rule "request headers are not passed on" secure-header-filtered "$dir"
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" 's|location /api/ {|location /api/v1/ {|'
expect_rule "/api/ no longer covers the handshake" secure-handshake-not-covered "$dir"
dir=$(fresh_copy); break_file "$dir/nginx.conf.template" '/location = \/healthz {/i\        location = /api/secure/handshake { return 404; }'
expect_rule "a separate handshake location can bypass the /api/ rules" secure-handshake-not-covered "$dir"

# Files that must not hold a wildcard address, and key material.
dir=$(fresh_copy); echo 'listen 0.0.0.0:8443;' >> "$dir/entrypoint.sh"
expect_rule "a wildcard address in the entrypoint" wildcard-outside-allowed-files "$dir"
dir=$(fresh_copy); echo 'docker run -p 18443:8443 harbour' >> "$dir/smoke-harbour.sh"; echo 'curl --host 0.0.0.0' >> "$dir/smoke-harbour.sh"
expect_rule "--host in the smoke script" wildcard-outside-allowed-files "$dir"
dir=$(fresh_copy); printf 'x' > "$dir/tls.key"
expect_rule "a key file in the folder" key-file-committed "$dir"
dir=$(fresh_copy); printf 'x' > "$dir/../deploy.key"
expect_rule "a key file in the repo root, outside harbour/" key-file-committed "$dir"
dir=$(fresh_copy); printf 'x' > "$dir/server.pem"
expect_rule "a pem file in the folder" key-file-committed "$dir"
dir=$(fresh_copy); printf -- '-----BEGIN %s-----\n' 'PRIVATE KEY' >> "$dir/entrypoint.sh"
expect_rule "private key text inside a script" key-material-committed "$dir"
dir=$(fresh_copy); rm "$dir/nginx.conf.template"
expect_rule "the template is missing" file-missing "$dir"

# The wildcard address and the listen port ARE allowed in the Containerfile and the template.
dir=$(fresh_copy); echo 'ENV SOMETHING=0.0.0.0' >> "$dir/Containerfile"; echo '# listen 0.0.0.0:8443;' >> "$dir/nginx.conf.template"
expect_exit "a wildcard address in the Containerfile and the template is allowed" 0 "$dir"

if [ "$failures" -gt 0 ]; then echo "FAIL check-harbour-selftest ($failures)"; exit 1; fi
echo "PASS check-harbour-selftest"
