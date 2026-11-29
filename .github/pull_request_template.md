## What and why

<!-- One or two sentences: the behaviour that changes and the reason. -->

## Evidence (every box needs a link or a file name)

- [ ] A failing test was written first, and its failing output is kept in `evidence/` (the `RED` file)
- [ ] The same test passes after the change (the `GREEN` file), and the whole suite passes
- [ ] The server stays the authority: the page shows what the API returned, and every API error shows its code, message and request id
- [ ] Keyboard play, labels and `prefers-reduced-motion` still work (the accessibility tests pass)
- [ ] No package was added, or the new package is exactly pinned, has an accepted ADR, and `npm audit` is attached
- [ ] No secret, kubeconfig or token is in the change
- [ ] Commit messages carry no attribution line

## Limits and what was not checked

<!-- Be honest: what is PENDING (network, the Mac, CI) and what you did not run. -->
