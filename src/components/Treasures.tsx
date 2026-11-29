// One line per treasure, in board order. A treasure is collected only when the server's list says so.
import type { Treasure } from '../api/types';

interface TreasuresProps {
  treasures: Treasure[];
  collected: string[];
}

export function Treasures({ treasures, collected }: TreasuresProps) {
  return (
    <ul className="treasures" role="list" aria-label="Treasures">
      {treasures.map((treasure) => (
        <li key={treasure.id}>
          {treasure.id}: {collected.includes(treasure.id) ? 'collected' : 'not yet found'}
        </li>
      ))}
    </ul>
  );
}
