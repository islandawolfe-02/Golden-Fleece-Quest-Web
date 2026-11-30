// The Clashing Rocks (the Symplegades): two craggy boulders, each with a lit face and a shaded face, cracks, spray at
// the base and a shadow cast on the sea. Shape, cracks and spray carry the meaning, so the rocks are told apart without
// colour. Decoration only.
export function RocksArt() {
  return (
    <svg className="rocks" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <ellipse className="rock-cast" cx="27" cy="43" rx="22" ry="3.5" />
      <path className="rock-body" d="M4 41 L8 27 L10 20 L16 12 L22 9 L26 15 L30 24 L33 41 Z" />
      <path className="rock-lit" d="M10 20 L16 12 L22 9 L24 13 L18 18 L15 28 L8 27 Z" />
      <path className="rock-shade" d="M22 9 L26 15 L30 24 L33 41 L24 41 L25 28 L24 13 Z" />
      <path className="rock-body" d="M25 41 L28 30 L31 21 L37 14 L43 19 L46 29 L45 41 Z" />
      <path className="rock-lit" d="M31 21 L37 14 L40 16 L35 22 L33 31 L28 30 Z" />
      <path className="rock-shade" d="M40 16 L43 19 L46 29 L45 41 L38 41 L40 28 Z" />
      <path className="rock-crack" d="M17 19 L15 26 L18 31 M36 24 L34 30 L37 35 M12 33 L15 36" />
      <path className="rock-spray" d="M2 43 Q6 38 10 43 T18 43 T26 43 T34 43 T42 43 T47 42" />
      <circle className="rock-spray" cx="8" cy="37" r="1.1" />
      <circle className="rock-spray" cx="44" cy="37" r="1.1" />
      <circle className="rock-spray" cx="25" cy="38" r="0.9" />
    </svg>
  );
}
