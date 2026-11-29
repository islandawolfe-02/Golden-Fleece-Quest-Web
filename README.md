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
