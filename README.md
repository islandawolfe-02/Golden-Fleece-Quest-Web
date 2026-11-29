# Golden-Fleece-Quest-Web

Frontend for the Golden Fleece Quest. Scaffold only (step 0).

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
| `ci.yml` | pull request, push to any branch except `main`, and called by `publish.yml` | commit-check (no attribution lines), build-test, audit, pinned-actions, e2e (three `HINT_MODE` values), image-smoke |
| `publish.yml` | push to `main`, release published | runs `ci.yml`, pushes the image for `linux/amd64` and `linux/arm64`, and on a release moves the `release` tag |
| `rollback.yml` | manual, input `version` | checks `vX.Y.Z` has both platforms, then moves `release` back to it |

- **Guard scripts** (each has a failing fixture in `tests/ci/ci-selftest.sh`): `check-actions-pinned.sh`, `check-no-attribution.sh`,
  `check-vulnerabilities.sh`, `check-workflows.sh` (least-privilege `permissions:`, no `pull_request_target`, no `${{ }}` inside
  `run:` lines, no secret but `GITHUB_TOKEN`, no deploy command).
- **PENDING is never a pass.** Every Action is a `TBD-blocked-network` placeholder until the network can give the real
  40-character SHA, so `check-actions-pinned.sh` exits 3 (PENDING) and the `pinned-actions` job fails on purpose until they are
  filled in. The e2e and harbour smoke runs need the composed backend (`tests/e2e/compose.yaml`, services images pinned by
  digest); until that file exists they write PENDING to the run summary and a warning.
- **Release approval (owner, once, during the Mac setup).** The owner creates the GitHub environment named `release` in the
  repository settings and adds himself as a required reviewer. Both jobs that move the `release` tag (`publish.yml` and
  `rollback.yml`) use `environment: release`, so GitHub waits for his approval. They also share the `release-tag`
  concurrency group, check the image and both platforms before retagging, and refuse to overwrite an existing `vX.Y.Z` tag.
  Nothing here touches GitHub from the work laptop.
