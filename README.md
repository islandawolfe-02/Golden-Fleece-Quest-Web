# Golden-Fleece-Quest-Web

Frontend for the Golden Fleece Quest: the voyage of the Argo, drawn as a navigator's chart.

## The screens (redesign, rows 20 to 24)

- **Title:** Play (`#new-game`) starts a new voyage. If this browser remembers a voyage, Resume voyage opens its saved state.
  Every visit starts on the title; no saved voyage opens automatically. Opening a voyage lifts the title away (a 150 ms fade for reduced motion).
- **Game screen:** the chart in the centre with fog of war, the compass, the seer, Reset (`#reset-voyage`: a new voyage on a new
  board; while a voyage is being played it asks first) and the menu button (`#papers-toggle`) for the **Ship's papers** drawer.
  The drawer is closed by default and holds the session id, Load session, the ship's log and the rehearsal tools.
- **Scenes:** the win, running out of provisions, and the wreck (on a generated board a move into a rock or off the edge ends
  the voyage as lost, owner decision D6; the 3 by 3 reference board keeps the 409 `ILLEGAL_ACTION` rule).
- All art is inline SVG drawn for this game; there are no picture files and no external fonts.

## Current-layout browser gate and archived supplied checker

The supplied checker (`browser-checks/supplied/`) needs cells on the first screen and clicks Load session without opening a
menu. The layout puts the title before the board and Load session in a closed drawer, so **the supplied checker prints FAIL.** The owner
chose this knowingly (decision D3, 2026-11-29): "my design everywhere, checker fails".
On 2026-12-07 the owner chose to replace its CI invocation with the current-layout Playwright and accessibility suite.
The supplied files and manual wrapper are preserved unchanged; their original FAIL remains recorded in
`evidence/mac/2026-12-07-current-layout-gate.txt`. It is not reported as a pass.
The blocking browser gate now follows Play before reading the board, opens Ship's papers before Load session,
and uses encrypted independent API reads. It also checks refused moves, hint modes, keyboard play and server-confirmed wins
(`tests/e2e/game.spec.ts`, `tests/e2e/layout.spec.ts` and `tests/a11y/accessibility.spec.ts`).
The pre-redesign backup is the tag `pre-redesign-2026-11-29`.

## Encrypted bodies (ADR 0019)

Every game call (`src/crypto/`) is encrypted in the browser with Web Crypto, on top of TLS: a handshake (ECDH P-256 then HKDF-SHA256)
gives two AES-256-GCM keys, and each request and answer body travels as `{ v, iv, ct }`. The rest of the app sees plain JSON.
The unit test `tests/unit/secureCryptoVector.test.ts` reproduces the known-answer vector of the ADR, which is how this half
interoperates with game-api. The supplied checker (`rehearse.mjs`) sends plain bodies, so it **also fails against the encrypting
backend, by design** (owner decision). `scripts/capture-evidence.mjs` still reads the stored board with a plain GET and needs the same
update before it is run against the encrypting backend.

## Running the unit tests

- `bash scripts/run-unit-tests.sh` (or `bash scripts/run-tests.sh unit`) is the gate to use on the work laptop.
  It copies the working tree (without `.git`, `node_modules`, `evidence/` and `dist/`) to a temporary folder on the
  WSL Linux disk, runs `npm ci` from the committed lockfile and `npm test` there, prints the tested commit, exits with
  the test run's own exit code and always deletes the copy.
- Why the copy exists: on the Windows disk (`/mnt/c`) vitest often hits its fixed 60 s worker-start limit and runs no
  tests (seen 4 times in a row in step 2a). The repo itself stays on the Windows disk; only the copy is on Linux.
- CI runs `npm test` directly (a Linux disk, no copy needed). `npm test` itself is unchanged.
- The script refuses a temporary folder under `/mnt/`. Its self-test is in `tests/e2e/harness-selftest.sh`.

## CI, publish and rollback (`.github/workflows`)

CI builds, tests, scans and pushes the harbour image. **CI never deploys** and the repo holds no deploy credential.

| Workflow | When | What |
|---|---|---|
| `ci.yml` | pull request, and called by `publish.yml` (a push to `main` goes through `publish.yml`; there is no push trigger, so nothing runs twice) | commit-check (no attribution lines), build-test, audit, pinned-actions, e2e (three `HINT_MODE` values), image-smoke |
| `publish.yml` | push to `main`, release published | runs `ci.yml`, pushes the image for `linux/amd64` and `linux/arm64`, and on a release moves the `release` tag |
| `rollback.yml` | manual, input `version` | checks `vX.Y.Z` has both platforms, then moves `release` back to it |

- **Guard scripts** (each has a failing fixture in `tests/ci/ci-selftest.sh`): `check-actions-pinned.sh`, `check-no-attribution.sh`,
  `check-vulnerabilities.sh`, `check-yaml.sh` (every YAML file under `.github` parses with PyYAML; PENDING, exit 3, if PyYAML is missing), `check-workflows.sh` (least-privilege `permissions:`, no `pull_request_target`, no `${{ }}` inside
  `run:` lines, no secret but `GITHUB_TOKEN`, no deploy command).
- **PENDING is never a pass.** Actions use verified release commits; harbour base images, the scanner and the composed
  backend use verified multi-platform index digests. The composed backend migrates its own test database before startup.
  Pin and configuration checks do not replace browser, image-scan or harbour smoke results. `push-image` in `publish.yml`
  needs the whole of `ci.yml`, so a failed or PENDING gate prevents publication. No workflow script may say
  `exit 0` (`check-workflows.sh` rule `pending-reads-as-pass`), so a PENDING step can never read as green.
- **Release environment guard (Mac setup, owner, in this order).** GitHub creates a missing `release` environment with no
  reviewers, so the jobs that use it (`move-release-tag` in `publish.yml`, and `rollback.yml`) refuse to run unless the
  repository variable `RELEASE_ENVIRONMENT_READY` is `true`. The owner (1) creates the environment `release` with himself
  as required reviewer, then (2) sets that variable to `true`.
- **Desktop browser coverage.** Chromium, Firefox and WebKit run the gameplay and accessibility suite in each of the three
  hint modes. Failure screenshots are retained with new-run diagnostics for one day; video and tracing are off.
  WebKit coverage does not establish actual Safari acceptance; installed Chrome and trusted Safari checks remain Mac steps.
  The local Mac runner temporarily skips Firefox because of its startup issue; Linux CI still requires all three engines.
- **Limitation: the CSP is not tested by the e2e job.** The end-to-end and accessibility runs drive the Vite dev server, not
  the harbour image. The separate image-smoke job opens the built TLS site in all three engines, checks the CSP and an encrypted
  session, and tests proxy refusals with the production encryption client. Its disposable certificate is explicitly trusted
  by the Node client; browsers ignore trust errors only for that test certificate. Compose supplies the private backend network
  for these tests. The complete deployment runs Harbour and the services in Minikube, using Kubernetes Service DNS.
- **Release approval (owner, once, during the Mac setup).** The owner creates the GitHub environment named `release` in the
  repository settings and adds himself as a required reviewer. Both jobs that move the `release` tag (`publish.yml` and
  `rollback.yml`) use `environment: release`, so GitHub waits for his approval. They also share the `release-tag`
  concurrency group, check the image and both platforms before retagging, and refuse to overwrite an existing `vX.Y.Z` tag.
  Nothing here touches GitHub from the work laptop.

## Evidence redaction

Evidence redacted 2026-11-29: local user names and the local folder path replaced with placeholders; nothing else changed.
`scripts/check-no-local-identity.sh` (run by `check-repo-hygiene.sh` and by CI) fails if a tracked text file carries a user path or a
build-tool name again. The PNG screenshots are not text and were not scanned.
