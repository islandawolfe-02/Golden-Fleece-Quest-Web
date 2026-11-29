// The three treasures of the myth as small original drawings: the Golden Fleece, the Dragon's Tooth, Medea's Charm.
// Decoration only: the cell label names the treasure and says whether it is collected.
import type { TreasureArt } from '../../game/treasureArt';

function Fleece() {
  return (
    <g>
      <path className="gold-fill" d="M8 10 C8 6 14 5 16 8 C18 5 25 6 24 11 C28 13 27 19 23 20 C24 25 18 27 16 24 C14 27 8 25 9 20 C5 19 4 13 8 10 Z" />
      <path className="gold-curl" d="M11 12 q2 -2 4 0 M17 11 q2 -2 4 1 M10 18 q2 2 4 0 M18 18 q2 2 4 -1" />
    </g>
  );
}

function Tooth() {
  return <path className="tooth" d="M12 5 C21 5 23 14 20 20 C19 25 17 28 16 28 C14 24 15 18 12 14 C10 11 10 8 12 5 Z" />;
}

function Charm() {
  return (
    <g>
      <path className="gold-ring" d="M11 11 Q16 1 21 11" />
      <circle className="gold-ring" cx="16" cy="19" r="8" />
      <circle className="charm-gem" cx="16" cy="19" r="3.2" />
    </g>
  );
}

const PICTURES: Record<TreasureArt, () => ReturnType<typeof Fleece>> = { fleece: Fleece, tooth: Tooth, charm: Charm };

export function TreasureIcon({ art }: { art: TreasureArt }) {
  const Picture = PICTURES[art];
  return (
    <svg className="treasure-icon" viewBox="0 0 32 32" aria-hidden="true" focusable="false" data-treasure={art}>
      <Picture />
    </svg>
  );
}
