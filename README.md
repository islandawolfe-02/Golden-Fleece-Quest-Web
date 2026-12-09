<h1 align="center">Golden Fleece Quest · Web</h1>

<p align="center">
  <strong>Sail the Argo. Find the Golden Fleece.</strong><br>
  A navigator's chart · Saved voyages · Keyboard play · Encrypted game requests
</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/islandawolfe-02/Golden-Fleece-Quest/main/assets/quest-banner.svg" alt="Golden Fleece Quest: the Argo sailing a navy sea" width="1200">
</p>

<p align="center">
  <a href="https://github.com/islandawolfe-02/Golden-Fleece-Quest-Web/actions/workflows/publish.yml"><img src="https://img.shields.io/github/actions/workflow/status/islandawolfe-02/Golden-Fleece-Quest-Web/publish.yml?branch=main&amp;event=push&amp;label=Frontend%20CI&amp;logo=githubactions&amp;logoColor=white&amp;labelColor=0B1B33" alt="Frontend main CI status"></a>
  <a href="https://github.com/islandawolfe-02/Golden-Fleece-Quest-Web/releases"><img src="https://img.shields.io/github/v/release/islandawolfe-02/Golden-Fleece-Quest-Web?label=Release&amp;labelColor=0B1B33&amp;color=E6B530" alt="Latest frontend release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-Apache--2.0-E6B530?labelColor=0B1B33" alt="License: Apache-2.0"></a>
  <a href="package.json"><img src="https://img.shields.io/badge/React-19.3.1-61DAFB?logo=react&amp;logoColor=white&amp;labelColor=0B1B33" alt="React 19.3.1"></a>
  <a href="package.json"><img src="https://img.shields.io/badge/TypeScript-6.0.3-3178C6?logo=typescript&amp;logoColor=white&amp;labelColor=0B1B33" alt="TypeScript 6.0.3"></a>
  <a href=".github/dependabot.yml"><img src="https://img.shields.io/badge/Dependabot-weekly-025E8C?logo=dependabot&amp;logoColor=white&amp;labelColor=0B1B33" alt="Dependabot configured weekly"></a>
</p>

<p align="center">
  <a href="#the-voyage">The game</a> ·
  <a href="#play-the-deployed-game">Play</a> ·
  <a href="#development-and-checks">Development</a> ·
  <a href="#harbour-the-production-edge">Harbour</a> ·
  <a href="#browser-and-accessibility-coverage">Testing</a> ·
  <a href="#verification-and-progress">Progress</a>
</p>

---

This is the browser game and Harbour edge for [Golden Fleece Quest](https://github.com/islandawolfe-02/Golden-Fleece-Quest), an academy capstone built around a sea-chart puzzle. React and TypeScript draw the voyage; the [backend services](https://github.com/islandawolfe-02/Golden-Fleece-Quest-Services) decide every move. [GitOps](https://github.com/islandawolfe-02/Golden-Fleece-GitOps) owns the Minikube deployment and reviewed image updates.

| The chart | The objective | Returning players | The server |
|:---:|:---:|:---:|:---:|
| **7 × 7**, with fog of war | **3 treasures**, then the lighthouse | **Play / Resume voyage** | **The only judge of game state** |

## The voyage

Jason and the Argonauts sail from the harbour to the lighthouse, uncovering the chart as they travel. Find the Golden Fleece, the Dragon's Tooth and Medea's Charm, each worth 10 points. Provisions limit the number of moves; on generated boards, sailing into a rock or off the chart wrecks the Argo.

| The sea chart | Ship's papers |
|:---:|:---:|
| ![The Argo on a fog-covered 7 by 7 chart with compass controls](https://raw.githubusercontent.com/islandawolfe-02/Golden-Fleece-Quest/main/screenshots/voyage-7x7.png) | ![Ship's papers showing saved-session controls and the ship's log](https://raw.githubusercontent.com/islandawolfe-02/Golden-Fleece-Quest/main/screenshots/ships-papers-drawer.png) |

| Screen or control | Behaviour |
|---|---|
| **Title** | Every visit starts here. Play creates a new voyage; Resume voyage appears when this browser remembers a session. Reloading waits for that choice. |
| **Chart and compass** | Display the state confirmed by the server. Direction controls support keyboard play as well as clicks. |
| **The seer** | Shows server-validated advice or a deterministic fallback. Asking for advice does not move the ship. |
| **Ship's papers** | A closed-by-default drawer containing the session id, Load session, the ship's log and rehearsal controls. |
| **Reset voyage** | Creates a new session and board, with confirmation during an active voyage. The previous server session remains stored. |
| **Result scenes** | A won voyage, exhausted provisions or a wreck follows the server result. The fixed reference board preserves its refused-move contract. |

The repeatable **3 × 3 reference board** is available with `?boardId=reference`: East, East, South, South wins with score 10. Generated boards have ten rocks and three treasures; their server-computed move budget has a floor of 30.

The chart art is inline SVG. The application uses system font stacks and serves its assets from its own origin; it does not fetch fonts from a CDN. More screenshots and the whole-system story live in the [project overview](https://github.com/islandawolfe-02/Golden-Fleece-Quest#screenshots).

## Play the deployed game

The supported demonstration runs locally in Minikube. With the cluster, Harbour TLS secret and trusted local certificate already configured, run from this checkout:

```bash
cd ../Golden-Fleece-GitOps
bash scripts/play.sh
```

Open **https://localhost:8443**. For the repeatable board, use **https://localhost:8443/?boardId=reference**. Installation and startup belong to the [GitOps runbooks](https://github.com/islandawolfe-02/Golden-Fleece-GitOps/tree/main/docs).

Resume uses the saved browser pointer to read the authoritative state from the backend. Sessions live in SQLite on the backend's retained PVC; the browser's fog and ship's log are local presentation state. Clearing browser storage can remove the pointer and local log without deleting the server session. A session id can be loaded through Ship's papers.

## Development and checks

Dependencies are pinned in `package.json` and `package-lock.json`; React and TypeScript are project dependencies. CI reads Node **22.23.5** from `.nvmrc`, while the Harbour recipe pins its own build image. No global React or TypeScript installation is needed.

From the frontend root:

```bash
npm ci
npm run lint
npm run typecheck
npm test
npm run build
```

For the development server:

```bash
npm run dev
```

Vite binds to `127.0.0.1` and proxies `/api` to `http://127.0.0.1:5055` by default. A running backend is required for gameplay. Set `API_PROXY_TARGET` when using a different local API address; use the Compose harness below for disposable integration checks. The Vite server is separate from the deployed Harbour TLS edge.

| Check | Scope |
|---|---|
| `npm test` | Unit/component behaviour, game-state presentation, errors, keyboard interactions and the encryption known-answer vector. |
| `npm run probes` | Eighteen deliberate lint/type probes must produce their expected outcomes. |
| `bash tests/ci/ci-selftest.sh` | Regression fixtures for workflow permissions, action pins, audit handling and browser-gate configuration. |
| `bash scripts/check-built-files.sh dist` | Built assets obey the edge's same-origin/CSP constraints. |
| `bash scripts/check-no-local-identity.sh` | Tracked text contains no personal paths or prohibited attribution. |

`bash scripts/run-tests.sh unit` remains an optional wrapper that runs the unit suite from a disposable copy using the lockfile and preserves its exit code. Its copy/install step is separate from the direct `npm test` command used by CI. The `all` wrapper combines unit tests, probes and static Harbour/YAML checks; it does not run the full browser matrix or build/run the edge image.

## Harbour: the production edge

Harbour packages the built `dist/` site in a non-root NGINX image. It terminates TLS and forwards the encrypted API traffic to game-api using Kubernetes Service DNS in the deployment.

```mermaid
flowchart LR
    Browser["React browser"] -->|"HTTPS + encrypted game bodies"| Harbour["Harbour · NGINX"]
    Harbour --> API["game-api"]
    API --> Store["session-store · SQLite"]
    API --> Hint["hint · validated advice"]
    Harbour -. "Access logs via Fluent Bit" .-> Loki["Loki / Grafana"]
```

| Boundary | Control |
|---|---|
| **Transport** | TLS 1.2/1.3 on container port 8443; certificates and keys are supplied at runtime. |
| **Browser content** | Same-origin assets and a restrictive CSP; no inline application scripts or external font host. |
| **API requests** | Rate limiting, a 2048-byte body ceiling, request-id assignment and API routing without stripping the secure-session header. |
| **Runtime** | Numeric non-root UID 10001; the smoke harness exercises a read-only filesystem and dropped capabilities. |
| **Observability** | Edge access records correlate with API responses and action spans through the request id. |

The [Containerfile](harbour/Containerfile) inherits the maintained NGINX image from GitOps. A new base or runtime build needs fresh scans and runtime checks. The [Harbour smoke test](harbour/smoke-harbour.sh) requires its Compose backend, builds the edge with a disposable test certificate, and checks headers, proxy refusals, encrypted sessions and the built page in all three browser engines. CI performs that setup separately from the Vite browser suite.

### Encrypted game bodies

The browser's [crypto module](src/crypto) uses Web Crypto: ECDH P-256 and HKDF-SHA256 establish directional AES-256-GCM keys; game bodies travel as `{ v, iv, ct }`. Request authenticated data binds the method, path and move-safety headers. [The known-answer vector test](tests/unit/secureCryptoVector.test.ts) checks interoperability with the backend contract.

The server remains authoritative. The client handles version conflicts, safe idempotent replay and uncertain outcomes rather than assuming a missing reply means a move was refused. Encryption adds no player accounts, and it does not authenticate the internal HTTP hop against an active attacker. See the [system security boundaries](https://github.com/islandawolfe-02/Golden-Fleece-Quest/blob/main/SECURITY.md).

## Browser and accessibility coverage

Linux CI runs the current-layout Playwright and axe suite in **Chromium, Firefox and WebKit**, once for each model hint mode: `success`, `validation` and `timeout`. At the v1.0.0 source revision, that is **25 scenarios × 3 engines per hint mode**. The suite starts through Play, opens Ship's papers before loading a session, and uses encrypted independent API reads to check stored results.

The harness uses digest-pinned backend images, migrates a disposable database and stops the resources it starts. With Docker, npm dependencies and the required browser engines installed:

```bash
bash tests/e2e/run-e2e-composed.sh success
bash tests/e2e/run-e2e-composed.sh validation
bash tests/e2e/run-e2e-composed.sh timeout
```

The recorded Mac runner skipped Firefox after a local startup/cleanup issue; Linux CI still requires it. WebKit checks do not establish installed Safari acceptance. The owner confirmed trusted Safari access and the reference-board win; the current release's complete demonstration remains a separate recording. Keyboard play, labels, live announcements and reduced-motion behaviour are covered, but automated checks are not a complete WCAG conformance audit or device-lab assessment.

Failure screenshots are enabled; browser video and tracing are off. The e2e workflow uploads current failed-run diagnostics with one-day retention instead of repeatedly uploading tracked historical evidence. [Artifact-policy evidence](evidence/mac/2026-12-06-artifact-policy.txt).

### Archived checker and capture helper

The unchanged [supplied checker](browser-checks/supplied) expects the old first-screen board and direct Load session control, and later sends plain API requests. It is incompatible with the redesigned title/drawer and encrypted protocol. Its recorded failure is preserved in [the layout-gate evidence](evidence/mac/2026-12-07-current-layout-gate.txt); it is not reported as a pass. The blocking CI gate is the current-layout browser/accessibility suite. The pre-redesign tag is `pre-redesign-2026-11-29`.

The historical [capture helper](scripts/capture-evidence.mjs) still contains a plain session GET. It needs adaptation before it can capture against the encrypted backend. Existing screenshots remain historical evidence; this README does not introduce a new capture or video workflow.

## CI, publish and rollback

| Workflow | Trigger | Responsibility |
|---|---|---|
| [ci.yml](.github/workflows/ci.yml) | Pull request, or called by publish | Commit checks, build/tests, npm audits, pinned actions/configuration, three hint-mode browser jobs and the built-edge image scan/smoke. |
| [publish.yml](.github/workflows/publish.yml) | Push to main or published release | Require the complete CI gate, publish Harbour for amd64/arm64 and verify its platform index. |
| [rollback.yml](.github/workflows/rollback.yml) | Manual input of an existing version | Validate both platforms and move the approved `release` tag back to that version. |

Main pushes publish commit-tagged images. Only a published version release can move `release`, after its guarded environment is approved. Configure the `release` environment with the owner as required reviewer, then set `RELEASE_ENVIRONMENT_READY=true`. Version tags are not overwritten, and incomplete verification is not treated as a pass.

CI holds no deployment credential. Image Updater notices approved `release` changes and writes a GitOps branch; the owner opens, reviews and merges its PR before Argo changes the cluster.

Dependabot proposes weekly **npm**, **GitHub Actions** and **Harbour container-base** updates. Its update-job success means a PR was prepared, not that its application tests or image scans passed. The composed backend digests and Kubernetes deployment pins have their own reviewed update paths.

## Verification and progress

The recorded [v1.0.0 release](https://github.com/islandawolfe-02/Golden-Fleece-Quest-Web/releases/tag/v1.0.0) uses source `28f9774`, with the explicit Play / Resume choice. [Main publication](https://github.com/islandawolfe-02/Golden-Fleece-Quest-Web/actions/runs/48078132047) and [release promotion](https://github.com/islandawolfe-02/Golden-Fleece-Quest-Web/actions/runs/48087861580) passed: **414 unit/component tests in 41 files**, the desktop browser matrix and the built-edge checks. The main run needed one retry after an intermittent WebKit hint result; its cause was not established. These are dated results, not fresh scans or a permanent security clearance.

| What got in the way | What changed | Evidence |
|---|---|---|
| The old checker assumed a different layout and plaintext API | Preserve its original failure and use the current-layout, encrypted browser/accessibility suite as the CI gate. | [Layout gate](evidence/mac/2026-12-07-current-layout-gate.txt) |
| Reloading went straight into a saved voyage | Every visit now opens the title; Resume preserves progress and Play creates a separate server session. | [Unit/source checks](evidence/mac/2026-12-08-title-resume-green.txt), [selected Mac browser checks](evidence/mac/2026-12-08-title-resume-browsers.txt) |
| A dev-server pass did not prove the production edge worked | Add separate built-Harbour TLS, CSP, encrypted-API and browser controls. | [TLS/runtime evidence](evidence/mac/2026-12-06-harbour-tls-runtime.txt) |
| Historical evidence was uploaded repeatedly | Upload only current failed-run diagnostics with one-day retention; keep video and tracing off. | [Artifact policy](evidence/mac/2026-12-06-artifact-policy.txt) |

The deployed demo remains loopback-only. The browser's saved pointer is not a backup, scans cover their recorded inventory/database, and live storage recovery and broader security acceptance need their own evidence. Current cross-repository releases and operational limits are recorded in [project status](https://github.com/islandawolfe-02/Golden-Fleece-Quest/blob/main/PROJECT-STATUS.md).

## Source map

| Path | Responsibility |
|---|---|
| [src/game](src/game) and [src/components](src/components) | Voyage state presentation, title, chart, controls and saved-session UI. |
| [src/api](src/api) and [src/crypto](src/crypto) | Typed API calls, response handling and encrypted transport. |
| [src/styles](src/styles) and [src/motion](src/motion) | Chart styling, system font stacks and motion behaviour. |
| [harbour](harbour) | Production edge recipe, NGINX configuration and runtime smoke checks. |
| [tests](tests) | Unit/component, gameplay, accessibility, edge and workflow regression checks. |
| [evidence](evidence) | Dated outcomes and preserved historical transcripts. |

---

<p align="center"><strong>Golden Fleece Quest</strong> · <a href="LICENSE">Apache-2.0</a><br>The browser asks. The server decides. Git records what runs.</p>
