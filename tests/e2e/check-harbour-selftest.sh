#!/usr/bin/env bash
# Usage: bash tests/e2e/check-harbour-selftest.sh
# Proves scripts/check-harbour.sh fails for each broken rule. Each case copies the real harbour folder to a temp dir,
# breaks ONE thing, and expects exit 1 with the named rule in the output. Also proves the folder as it is has no broken
# rule (exit 3: PENDING, because the base images are still placeholders), and that real digests turn that into a pass.
# Nothing is built or run, and nothing in the repo is touched.
set -u
cd "$(dirname "$0")/../.." || exit 2
checker="scripts/check-harbour.sh"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
failures=0

DIGEST="sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"

# fresh_copy: a new copy of the real folder; prints its path. (mktemp, not a counter: this runs in a subshell.)
fresh_copy() {
  local dir
  dir=$(mktemp -d "$work/case.XXXXXX") && cp -r harbour/. "$dir"
  echo "$dir"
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

# The folder as it is: nothing broken, but the base images are placeholders, so PENDING (exit 3), never a pass.
expect_exit "the real folder has no broken rule (pending: base images)" 3 harbour
dir=$(fresh_copy)
break_file "$dir/Containerfile" "s|:TBD-blocked-network@sha256:TBD-blocked-network|@$DIGEST|"
expect_exit "real digests make it pass" 0 "$dir"

# Containerfile rules.
dir=$(fresh_copy); break_file "$dir/Containerfile" '/^USER /d'
expect_rule "no USER line" user-missing "$dir"
dir=$(fresh_copy); break_file "$dir/Containerfile" 's/^USER .*/USER root/'
expect_rule "USER root" user-is-root "$dir"
dir=$(fresh_copy); break_file "$dir/Containerfile" 's/^USER .*/USER 0/'
expect_rule "USER 0" user-is-root "$dir"
dir=$(fresh_copy); break_file "$dir/Containerfile" 's/^USER .*/USER nginx/'
expect_rule "USER by name" user-not-numeric "$dir"
dir=$(fresh_copy); break_file "$dir/Containerfile" '0,/^FROM .*nginx-unprivileged[^ ]*/s||FROM docker.io/nginxinc/nginx-unprivileged:1.27|'
expect_rule "a base image with no digest" base-not-pinned-by-digest "$dir"
dir=$(fresh_copy); break_file "$dir/Containerfile" '0,/^FROM .*nginx-unprivileged[^ ]*/s||FROM docker.io/nginxinc/nginx-unprivileged:1.27@sha256:abc|'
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

# Files that must not hold a wildcard address, and key material.
dir=$(fresh_copy); echo 'listen 0.0.0.0:8443;' >> "$dir/entrypoint.sh"
expect_rule "a wildcard address in the entrypoint" wildcard-outside-allowed-files "$dir"
dir=$(fresh_copy); echo 'docker run -p 18443:8443 harbour' >> "$dir/smoke-harbour.sh"; echo 'curl --host 0.0.0.0' >> "$dir/smoke-harbour.sh"
expect_rule "--host in the smoke script" wildcard-outside-allowed-files "$dir"
dir=$(fresh_copy); printf 'x' > "$dir/tls.key"
expect_rule "a key file in the folder" key-file-committed "$dir"
dir=$(fresh_copy); printf 'x' > "$dir/server.pem"
expect_rule "a pem file in the folder" key-file-committed "$dir"
dir=$(fresh_copy); printf -- '-----BEGIN %s-----\n' 'PRIVATE KEY' >> "$dir/entrypoint.sh"
expect_rule "private key text inside a script" key-material-committed "$dir"
dir=$(fresh_copy); rm "$dir/nginx.conf.template"
expect_rule "the template is missing" file-missing "$dir"

# The wildcard address and the listen port ARE allowed in the Containerfile and the template.
dir=$(fresh_copy); echo 'ENV SOMETHING=0.0.0.0' >> "$dir/Containerfile"; echo '# listen 0.0.0.0:8443;' >> "$dir/nginx.conf.template"
expect_exit "a wildcard address in the Containerfile and the template is allowed" 3 "$dir"

if [ "$failures" -gt 0 ]; then echo "FAIL check-harbour-selftest ($failures)"; exit 1; fi
echo "PASS check-harbour-selftest"
