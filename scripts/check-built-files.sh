#!/usr/bin/env bash
# Usage: bash scripts/check-built-files.sh [dist folder]      (default: dist)
# Checks the BUILT files against the CSP the NGINX edge sends (script-src 'self'; style-src 'self'; font-src 'self'):
#   1. index.html has no inline script, no <style> tag, no style="" attribute and no on...="" handler.
#   2. No built file holds an absolute URL for our own API (127.0.0.1, localhost, or http(s)://host/api).
#   3. No built file holds an http:// link. The one allowed text is the XML namespace http://www.w3.org/..., which
#      React and SVG use as a name and never fetch.
#   4. Every url() in a built style file is on our own origin (no https://, http:// or // host), so no font CDN.
# Exit code: 0 all clear, 1 a rule is broken, 2 a setup problem (no such folder).
set -u
dist="${1:-dist}"
if [ ! -f "$dist/index.html" ]; then echo "no $dist/index.html (run npm run build first)"; exit 2; fi
failures=0
fail() { echo "FAIL $1"; failures=$((failures + 1)); }

index_one_line=$(tr '\n' ' ' < "$dist/index.html")

inline_scripts=$(printf '%s' "$index_one_line" | grep -oiE '<script[^>]*>' | grep -viE 'src[[:space:]]*=')
if [ -n "$inline_scripts" ]; then fail "index.html has an inline script: $inline_scripts"; fi
if printf '%s' "$index_one_line" | grep -qiE '<style[ >]'; then fail "index.html has a <style> tag"; fi
if printf '%s' "$index_one_line" | grep -qiE '<[a-z][^>]*[[:space:]]style[[:space:]]*='; then fail "index.html has a style attribute"; fi
if printf '%s' "$index_one_line" | grep -qiE '<[a-z][^>]*[[:space:]]on[a-z]+[[:space:]]*='; then fail "index.html has an inline event handler"; fi

# -I skips binary files (fonts, images); every other built file is text.
# URLs stop at every JavaScript quote style, including Vite's backtick strings.
url_chars='[^[:space:]"'"'"'`)]'
absolute_api="(https?:)?//(127\\.0\\.0\\.1|localhost)|https?://${url_chars}*/api"
if grep -rIiE "$absolute_api" "$dist" >/dev/null; then
  fail "a built file names an absolute API address: $(grep -rInoE "$absolute_api" "$dist" | head -3)"
fi
if grep -rIoE "http://${url_chars}*" "$dist" | grep -v 'http://www\.w3\.org/' | grep -q .; then
  fail "a built file has an http:// link: $(grep -rIoE "http://${url_chars}*" "$dist" | grep -v 'http://www\.w3\.org/' | head -3)"
fi

css_files=$(find "$dist" -name '*.css')
if [ -n "$css_files" ]; then
  # shellcheck disable=SC2086 # the names have no spaces: they are Vite's hashed file names
  if grep -ioE "url\([[:space:]]*['\"]?(https?:)?//" $css_files | grep -q .; then fail "a style file loads something from another host"; fi
  # The edge CSP is img-src/font-src 'self', which blocks data: URLs, so an inlined asset would break in production.
  if grep -ioE "url\([[:space:]]*['\"]?data:" $css_files | grep -q .; then fail "a style file inlines a data: URL, which the edge CSP blocks"; fi
fi

if [ "$failures" -eq 0 ]; then echo "PASS check-built-files ($dist)"; fi
if [ "$failures" -eq 0 ]; then exit 0; fi
exit 1
