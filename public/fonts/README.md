# Fonts

The design (frontend-design-direction.md section 2) uses two open fonts, both under the SIL Open Font Licence 1.1
(OFL). They are served from our own origin (no font CDN), which keeps the CSP `font-src 'self'`.

| Font | Used for | File | Licence text | SHA-256 |
|---|---|---|---|---|
| GFS Neohellenic (Greek Font Society) | the title, headings, the win line | `TBD (blocked: network)` | `TBD (blocked: network)` | `TBD (blocked: network)` |
| Atkinson Hyperlegible Next (Braille Institute) | the log, the controls, the numbers | `TBD (blocked: network)` | `TBD (blocked: network)` | `TBD (blocked: network)` |

## Status (step 12, 2026-11-29)

The download was refused on the work laptop (executed on work laptop, WSL, 2026-11-29: the network request for the
official sources was denied by the permission system, so no file was fetched). No font file was made by hand and none
was taken from anywhere else. Until the files are fetched from the official sources, the page uses a system font stack
(`src/styles/fonts.css`): Georgia for headings, the system UI font for text. Nothing breaks, and the layout is the same.

## What to do when the files are fetched (Mac or CI, with network)

1. Download each family from its official source, keep the OFL text next to the file, and record the licence and the
   SHA-256 of every file in the table above (`sha256sum`).
2. Put the `.woff2` files in this folder.
3. Add one block per file to `src/styles/fonts.css`, for example:

   ```css
   @font-face {
     font-family: "GFS Neohellenic";
     src: url("/fonts/GFSNeohellenic.woff2") format("woff2");
     font-display: swap; /* the system font shows at once, the designed font swaps in */
   }
   ```

4. Run `bash scripts/check-built-files.sh` (it fails if a `url()` leaves our origin) and the unit tests.
