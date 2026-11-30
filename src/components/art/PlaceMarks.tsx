// Pagasae, where the Argo was launched (a quay with posts and a pennant), and Iolcus, home (a lighthouse with its beams).
// Decoration only: the cell label says which place it is.
export function HarbourMark() {
  return (
    <svg className="harbour-mark" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path className="mark-line" d="M4 34 L44 34 M10 34 L10 42 M22 34 L22 42 M34 34 L34 42 M10 34 L10 14" />
      <path className="mark-pennant" d="M10 14 L24 18 L10 22 Z" />
      <path className="mark-foam" d="M3 45 Q9 42 15 45 T27 45 T39 45 T46 45" />
    </svg>
  );
}

export function Lighthouse() {
  return (
    <svg className="lighthouse" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path className="mark-beam" d="M24 11 L2 5 M24 11 L46 5 M24 11 L3 17 M24 11 L45 17" />
      <path className="mark-tower" d="M17 41 L20.5 19 L27.5 19 L31 41 Z" />
      <path className="mark-band" d="M19.2 28 L28.8 28 L29.6 33 L18.4 33 Z" />
      <rect className="mark-gallery" x="17.5" y="17" width="13" height="2.5" />
      <rect className="mark-lantern" x="20.5" y="10" width="7" height="7" />
      <path className="mark-roof" d="M19.5 10 L24 5 L28.5 10 Z" />
      <path className="mark-rocks" d="M10 42 L15 38 L33 38 L38 42 Z" />
      <path className="mark-foam" d="M3 45 Q9 42 15 45 T27 45 T39 45 T46 45" />
    </svg>
  );
}
