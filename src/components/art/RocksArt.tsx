// The Clashing Rocks (the Symplegades): two jagged boulders with hatching and a line of foam at the foot.
// Shape and hatching carry the meaning, so the rocks are told apart without colour. Decoration only.
export function RocksArt() {
  return (
    <svg className="rocks" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path className="rock-body" d="M5 40 L11 21 L21 11 L30 18 L34 40 Z" />
      <path className="rock-body" d="M26 40 L30 25 L38 15 L44 24 L46 40 Z" />
      <path className="rock-hatch" d="M12 36 L17 24 M18 38 L23 24 M24 36 L26 28 M32 38 L38 24 M38 38 L42 28" />
      <path className="rock-foam" d="M2 43 Q8 39 14 43 T26 43 T38 43 T46 43" />
    </svg>
  );
}
