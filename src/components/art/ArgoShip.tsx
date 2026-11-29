// The Argo: an original drawing of a Greek galley (a pentekonter) seen from the side, facing east. A curved dark hull
// with a raised stern, a row of oars, one square sail with a small gold fleece, and an eye painted on the prow.
// Decoration only: the chart cell's own label names the ship. The colours come from classes in art.css.
import type { Facing } from '../../game/facing';

interface ArgoShipProps {
  facing: Facing;
  /** Moves made since the voyage opened. The oars are made new for each one, so they row once per accepted move. */
  strokes: number;
}

const OAR_ROOTS = ['14', '23', '32', '41', '50'];
const OAR_SLANT = 6;

/** Oars: slanted lines from the hull's side down into the water. */
function Oars({ strokes }: { strokes: number }) {
  return (
    <g key={strokes} className="argo-oars">
      {OAR_ROOTS.map((root) => (
        <line key={root} className="argo-oar" x1={root} y1="28" x2={String(Number(root) - OAR_SLANT)} y2="39" />
      ))}
    </g>
  );
}

/** The hull: raised stern on the left, prow curling up on the right, a painted eye on the prow. */
function Hull() {
  return (
    <g>
      <path className="argo-hull" d="M5 11 C5 11 7 22 12 26 L52 26 C57 26 60 22 62 17 C61 29 52 34 42 34 L18 34 C11 34 6 28 5 11 Z" />
      <path className="argo-strake" d="M12 30 L50 30" />
      <circle className="argo-eye" cx="54" cy="24" r="2.4" />
      <circle className="argo-pupil" cx="54.6" cy="24" r="1" />
    </g>
  );
}

/** The mast, the yard and the square sail with the gold fleece on it. */
function Sail() {
  return (
    <g>
      <line className="argo-mast" x1="32" y1="26" x2="32" y2="3" />
      <path className="argo-sail" d="M19 6 L45 6 L43 21 Q32 25 21 21 Z" />
      <line className="argo-yard" x1="17" y1="6" x2="47" y2="6" />
      <ellipse className="argo-fleece" cx="32" cy="14" rx="5.5" ry="3.8" />
      <circle className="argo-fleece" cx="27.5" cy="13" r="1.8" />
      <circle className="argo-fleece" cx="36.5" cy="13" r="1.8" />
    </g>
  );
}

export function ArgoShip({ facing, strokes }: ArgoShipProps) {
  return (
    <svg className="argo-ship" viewBox="0 0 64 40" aria-hidden="true" focusable="false" data-facing={facing} data-rowing={strokes > 0 ? 'true' : undefined}>
      <Oars strokes={strokes} />
      <Hull />
      <Sail />
    </svg>
  );
}
