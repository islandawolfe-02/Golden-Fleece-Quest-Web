// Which board "New game" starts. The supplied browser checker opens the page with ?boardId=reference (Q46).
export const REFERENCE_BOARD_ID = 'reference';
export const RANDOM_BOARD_ID = 'random-7x7';

/** Only the reference board can be asked for by the URL; any other value gives the random board. */
export function boardIdFromUrl(search: string): string {
  const asked = new URLSearchParams(search).get('boardId');
  return asked === REFERENCE_BOARD_ID ? REFERENCE_BOARD_ID : RANDOM_BOARD_ID;
}
