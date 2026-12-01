# AGENTS.md — Golden-Fleece-Quest-Web (P5 "Golden Fleece Quest")

Guidance for an AI coding agent (e.g. Codex) working in this repository on the owner's Mac. Read it before
changing anything.

## What this repo is
The **React + TypeScript** front end (Vite, Tailwind, Motion, TanStack Query, canvas-confetti) and the **harbour**
NGINX **edge image** (`harbour/`: TLS, static files, `/api` proxy, rate/size limits, request id). The browser talks
to game-api over an **app-layer encrypted channel** (`src/crypto/`). Our own Playwright + axe tests are in
`tests/e2e/`.

## Golden rules (do not break)
- **Commit as the owner, locally only:** `git config user.name "islandawolfe-02"` and
  `git config user.email "353726955+islandawolfe-02@users.noreply.github.com"`. **Never `--global`.**
- **Never add attribution:** no `Co-Authored-By:` trailer, no "Generated with …" line, no tool or agent names in any
  commit, PR or file.
- **One branch per change:** `<type>/<short-summary>` (feat/fix/test/refactor/chore/docs/build/ci). Commit, test,
  then `git switch main && git merge --no-ff <branch>`. **Keep** merged branches. Conventional Commits.
- **TDD:** a failing test first (keep the RED evidence), then the smallest change that passes.
- **Beginner-readable + accessible:** plain names, one job per function, named constants, a short why-comment.
  Keep **WCAG 2.2 AA**, keyboard play, and `prefers-reduced-motion` support. Keep the supplied element ids and the
  `?boardId=reference` board so the automated checks still find things.
- **No new npm package without an ADR.** Only maintained, exactly-pinned, non-vulnerable versions; prove it with
  `npm audit --omit=dev`.
- The server is the sole judge; the browser only shows what the server returns.

## Build & test (macOS arm64, Node)
- `npm ci` first.
- Unit + checks: `bash scripts/run-tests.sh` (unit tests run from a temp Linux-disk copy via
  `scripts/run-unit-tests.sh`, plus lint, typecheck, build, hygiene).
- Our e2e (needs the backend built in the services repo): `npx playwright install chromium`, then
  `bash tests/e2e/run-e2e-composed.sh success` (also `validation` / `timeout` hint modes).
- harbour image (Mac only, never on the laptop): `bash harbour/smoke-harbour.sh` and `nginx -t`. Check the edge
  headers (above all the CSP) in a real browser — the e2e uses the Vite dev server, not harbour.

## Encryption (ADR-0019)
`src/crypto/` must match the backend's wire contract byte-for-byte, including **Amendment 2** (the request AAD binds
`If-Match` + `Idempotency-Key`) and the client rule that a non-secure response on an encrypted route is treated as
tampering (result-unknown) except for the listed pre-decrypt error codes and 413/429. Uses `crypto.subtle` only
(works on `localhost`/`127.0.0.1` and over HTTPS). The known-answer vector test is
`tests/unit/secureCryptoVector.test.ts`; its `ct` must equal the value recorded in `adr/0019-*.md`.

## Known-by-design (do not "fix")
- The **supplied checker fails** on purpose (owner decision D3 — the redesigned title is Play-only — and encryption
  is required). Record the FAIL; don't edit the checker.
- The ship's log and fog-of-war live in browser **localStorage** — local-only, never sent, not a leak.

## This is the Mac
Unlike the owner's work laptop, the Mac is where the harbour image is built and served. Running `nginx -t`, building
images and binding the cluster are expected here. Do not copy any "127.0.0.1 only / never build images" rule — that
was a work-laptop policy.
