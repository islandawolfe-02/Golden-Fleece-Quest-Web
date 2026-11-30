// One line per treasure, in board order: its picture, its myth name and whether it is found. A treasure is found only
// when the server's list says so. The word "found" carries the state, so colour is never the only signal.
import type { Treasure } from '../api/types';
import { treasureLookAt } from '../game/treasureArt';
import { TreasureIcon } from './art/TreasureIcons';

interface TreasuresProps {
  treasures: Treasure[];
  collected: string[];
}

/** "the Golden Fleece" -> "The Golden Fleece", so the name starts a line. */
function startOfLine(name: string): string {
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export function Treasures({ treasures, collected }: TreasuresProps) {
  return (
    <ul className="treasures boxed" role="list" aria-label="Treasures">
      {treasures.map((treasure, index) => {
        const look = treasureLookAt(index);
        const isFound = collected.includes(treasure.id);
        return (
          <li key={treasure.id} data-found={isFound ? 'true' : 'false'}>
            <TreasureIcon art={look.art} />
            <span>{startOfLine(look.name)}: {isFound ? 'found' : 'not yet found'}</span>
          </li>
        );
      })}
    </ul>
  );
}
