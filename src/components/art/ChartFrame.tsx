// The chart's frame: a thin Greek-key (meander) border on the four sides and a compass rose engraved in one corner.
// Decoration only, drawn as inline SVG (no picture files). The pattern ids are unique per strip.
const EDGES = ['top', 'bottom', 'left', 'right'] as const;
const KEY_PATH = 'M1 13 V1 H13 V9 H5 V5 H9';

function MeanderStrip({ edge }: { edge: (typeof EDGES)[number] }) {
  const patternId = `meander-${edge}`;
  // The sides run vertically, so their pattern is turned a quarter.
  const turn = edge === 'left' || edge === 'right' ? 'rotate(90)' : undefined;
  return (
    <svg className="meander" data-edge={edge} aria-hidden="true" focusable="false">
      <defs>
        <pattern id={patternId} width="14" height="14" patternUnits="userSpaceOnUse" patternTransform={turn}>
          <path className="meander-line" d={KEY_PATH} />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${patternId})`} />
    </svg>
  );
}

export function MeanderFrame() {
  return (
    <>
      {EDGES.map((edge) => (
        <MeanderStrip key={edge} edge={edge} />
      ))}
    </>
  );
}

/** A compass rose: a ring, a long four-point star for the four winds and a short one between them. */
export function CompassRose() {
  return (
    <svg className="compass-rose" viewBox="0 0 56 56" aria-hidden="true" focusable="false">
      <circle className="rose-ring" cx="28" cy="28" r="22" />
      <path className="rose-star" d="M28 2 L32 24 L54 28 L32 32 L28 54 L24 32 L2 28 L24 24 Z" />
      <path className="rose-star-small" d="M28 12 L30 26 L44 28 L30 30 L28 44 L26 30 L12 28 L26 26 Z" transform="rotate(45 28 28)" />
      <path className="rose-north" d="M28 0 L24 9 L32 9 Z" />
    </svg>
  );
}

/** A fine parchment grain over the chart: noise made by an inline SVG filter (no picture file, so the CSP's img-src 'self' holds).
    It lies above the squares, is hidden from screen readers and never takes a click. */
export function ChartGrain() {
  return (
    <svg className="chart-grain" aria-hidden="true" focusable="false">
      <filter id="chart-grain-noise" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" />
        <feColorMatrix type="saturate" values="0" />
      </filter>
      <rect width="100%" height="100%" filter="url(#chart-grain-noise)" />
    </svg>
  );
}
