#!/usr/bin/env bash
# Usage: bash tests/e2e/check-built-files-selftest.sh
# Proves scripts/check-built-files.sh passes a clean dist folder and fails each kind of bad one.
# The folders are made in a temp dir; nothing in the repo is touched.
set -u
cd "$(dirname "$0")/../.." || exit 2
checker="scripts/check-built-files.sh"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
failures=0

# make_dist <name>: a clean dist folder with an index.html, one script file and one style file.
make_dist() {
  local dir="$work/$1"
  mkdir -p "$dir/assets"
  printf '<!doctype html><html><head><link rel="stylesheet" href="/assets/app.css"></head><body><div id="root"></div><script type="module" src="/assets/app.js"></script></body></html>\n' > "$dir/index.html"
  printf 'const svg="http://www.w3.org/2000/svg"; fetch("/api/sessions");\n' > "$dir/assets/app.js"
  printf 'body{background:#26183a}\n' > "$dir/assets/app.css"
  echo "$dir"
}

# expect <name> <expected exit> <dir>
expect() {
  local name=$1 expected=$2 dir=$3 actual
  bash "$checker" "$dir" >/dev/null 2>&1
  actual=$?
  if [ "$actual" -eq "$expected" ]; then echo "OK   $name"; else echo "FAIL $name (expected exit $expected, got $actual)"; failures=$((failures + 1)); fi
}

expect "a clean dist passes" 0 "$(make_dist clean)"

dir=$(make_dist loopback-help); echo 'const help="Use HTTPS or localhost (127.0.0.1) for a secure browser context.";' >> "$dir/assets/app.js"
expect "loopback names in help text pass" 0 "$dir"

dir=$(make_dist backtick-namespace); printf '%s\n' 'const svg=`http://www.w3.org/2000/svg`; fetch(`/api/sessions`);' > "$dir/assets/app.js"
expect "a backtick-quoted SVG namespace and relative API pass" 0 "$dir"

dir=$(make_dist https-loopback); echo 'fetch("https://localhost")' >> "$dir/assets/app.js"
expect "an HTTPS loopback API URL fails" 1 "$dir"

dir=$(make_dist relative-loopback); echo 'fetch("//127.0.0.1:5055/health")' >> "$dir/assets/app.js"
expect "a protocol-relative loopback URL fails" 1 "$dir"

dir=$(make_dist https-api); printf '%s\n' 'fetch(`https://example.com/api/sessions`)' >> "$dir/assets/app.js"
expect "a backtick-quoted absolute API URL fails" 1 "$dir"

dir=$(make_dist backtick-http); printf '%s\n' 'const link=`http://example.com/`; const svg=`http://www.w3.org/2000/svg`;' > "$dir/assets/app.js"
expect "an HTTP link beside a backtick-quoted SVG namespace fails" 1 "$dir"

dir=$(make_dist inline-script); sed -i 's|<div id="root"></div>|<div id="root"></div><script>alert(1)</script>|' "$dir/index.html"
expect "an inline script fails" 1 "$dir"

dir=$(make_dist inline-style-tag); sed -i 's|<head>|<head><style>body{}</style>|' "$dir/index.html"
expect "an inline style tag fails" 1 "$dir"

dir=$(make_dist inline-style-attr); sed -i 's|<div id="root">|<div id="root" style="color:red">|' "$dir/index.html"
expect "an inline style attribute fails" 1 "$dir"

dir=$(make_dist inline-handler); sed -i 's|<div id="root">|<div id="root" onclick="x()">|' "$dir/index.html"
expect "an inline event handler fails" 1 "$dir"

dir=$(make_dist absolute-api); echo 'fetch("http://127.0.0.1:5055/api/sessions")' >> "$dir/assets/app.js"
expect "an absolute API URL fails" 1 "$dir"

dir=$(make_dist http-link); echo 'const a="http://example.com/x"' >> "$dir/assets/app.js"
expect "an http:// link fails" 1 "$dir"

dir=$(make_dist remote-font); echo '@font-face{font-family:x;src:url(https://fonts.example.com/x.woff2)}' >> "$dir/assets/app.css"
expect "a font from another host fails" 1 "$dir"

dir=$(make_dist protocol-relative-font); echo '@font-face{font-family:x;src:url(//fonts.example.com/x.woff2)}' >> "$dir/assets/app.css"
expect "a protocol-relative font fails" 1 "$dir"

dir=$(make_dist data-url); echo '.x{background:url(data:image/png;base64,AAAA)}' >> "$dir/assets/app.css"
expect "an inlined data: url fails (the edge CSP blocks it)" 1 "$dir"

dir=$(make_dist quoted-data-url); echo ".x{background:url('data:image/svg+xml,x')}" >> "$dir/assets/app.css"
expect "a quoted data: url fails" 1 "$dir"

dir=$(make_dist own-font); echo '@font-face{font-family:x;src:url(/fonts/x.woff2)}' >> "$dir/assets/app.css"
expect "a font from our own origin passes" 0 "$dir"

expect "a missing folder is a setup problem (exit 2)" 2 "$work/nope"

if [ "$failures" -eq 0 ]; then echo "PASS check-built-files-selftest"; else echo "FAILED $failures"; fi
exit "$failures"
