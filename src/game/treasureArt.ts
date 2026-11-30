// The three treasures of the myth, in board order. The board names them t1, t2 and t3; the page gives each a picture and a name.
export type TreasureArt = 'fleece' | 'tooth' | 'charm';

export interface TreasureLook {
  art: TreasureArt;
  /** Sentence case with the article, so it reads inside a sentence: "the Golden Fleece". */
  name: string;
}

const LOOKS: TreasureLook[] = [
  { art: 'fleece', name: 'the Golden Fleece' },
  { art: 'tooth', name: "the Dragon's Tooth" },
  { art: 'charm', name: "Medea's Charm" },
];

/** The look of the treasure at this place in the board's list. A board never holds more than three, but the list wraps rather than fail. */
export function treasureLookAt(index: number): TreasureLook {
  const look = LOOKS[index % LOOKS.length];
  return look ?? { art: 'fleece', name: 'the Golden Fleece' };
}

/** The names of the treasures the server lists as collected, in the board's order: "the Golden Fleece". */
export function foundTreasureNames(treasures: { id: string }[], collected: string[]): string[] {
  const names: string[] = [];
  for (let index = 0; index < treasures.length; index += 1) {
    const treasure = treasures[index];
    if (treasure !== undefined && collected.includes(treasure.id)) {
      names.push(treasureLookAt(index).name);
    }
  }
  return names;
}

/** "a", "a and b", "a, b and c". */
export function joinNames(names: string[]): string {
  if (names.length <= 1) {
    return names.join('');
  }
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1] ?? ''}`;
}
