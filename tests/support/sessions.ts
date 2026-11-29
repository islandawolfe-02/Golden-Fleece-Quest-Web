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

// What GET /api/boards/reference answers: the board alone, the same one the session envelope carries.
export const REFERENCE_BOARD_JSON = JSON.stringify(JSON.parse(REFERENCE_SESSION_JSON).board);

// A 7 by 7 board with 10 walls in row-major order (literal values; solvability is the server's job, not the chart's).
export const SEVEN_BY_SEVEN_BOARD = {
  id: 'random-7x7',
  name: 'Random 7 by 7',
  width: 7,
  height: 7,
  start: { x: 0, y: 0 },
  walls: [
    { x: 1, y: 0 },
    { x: 3, y: 1 },
    { x: 5, y: 1 },
    { x: 2, y: 2 },
    { x: 4, y: 2 },
    { x: 1, y: 4 },
    { x: 5, y: 4 },
    { x: 0, y: 5 },
    { x: 3, y: 5 },
    { x: 5, y: 6 },
  ],
  treasures: [
    { id: 't1', x: 6, y: 0, value: 10 },
    { id: 't2', x: 0, y: 3, value: 10 },
    { id: 't3', x: 4, y: 5, value: 10 },
  ],
  exit: { x: 6, y: 6 },
  initialMoves: 22,
};

// The same session after one East move (api-endpoints.md: the position moves and one day of provisions is used).
export const MOVED_SESSION_JSON = REFERENCE_SESSION_JSON.replace(
  '"position":{"x":0,"y":0},"movesRemaining":6',
  '"position":{"x":1,"y":0},"movesRemaining":5',
);
