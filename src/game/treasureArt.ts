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
