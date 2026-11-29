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
      <path className="mark-beam" d="M24 12 L2 6 M24 12 L46 6 M24 12 L4 20 M24 12 L44 20" />
      <path className="mark-tower" d="M18 42 L21 18 L27 18 L30 42 Z" />
      <rect className="mark-lantern" x="20" y="10" width="8" height="8" />
      <path className="mark-line" d="M19 30 L29 30 M18.5 36 L29.5 36" />
      <path className="mark-foam" d="M3 45 Q9 42 15 45 T27 45 T39 45 T46 45" />
    </svg>
  );
}
