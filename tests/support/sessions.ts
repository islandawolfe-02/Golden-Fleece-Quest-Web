// A session answer as the built backend sends it (api-endpoints.md, "Session envelope"), as JSON text for the fake fetch.
export const REFERENCE_SESSION_JSON = JSON.stringify({
  sessionId: 'a1b2c3d4e5f60718293a4b5c6d7e8f90',
  boardId: 'reference',
  state: { position: { x: 0, y: 0 }, movesRemaining: 6, score: 0, collected: [], status: 'playing' },
  board: {
    id: 'reference',
    name: 'Reference treasure hunt',
    width: 3,
    height: 3,
    start: { x: 0, y: 0 },
    walls: [{ x: 1, y: 1 }],
    treasures: [{ id: 't1', x: 2, y: 0, value: 10 }],
    exit: { x: 2, y: 2 },
    initialMoves: 6,
  },
  id: 'a1b2c3d4e5f60718293a4b5c6d7e8f90',
});

// The same session after one East move (api-endpoints.md: the position moves and one day of provisions is used).
export const MOVED_SESSION_JSON = REFERENCE_SESSION_JSON.replace(
  '"position":{"x":0,"y":0},"movesRemaining":6',
  '"position":{"x":1,"y":0},"movesRemaining":5',
);
