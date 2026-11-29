import { describe, expect, test } from 'vitest';
import { parseSessionEnvelope } from '../../src/api/parse';

// The reference session as the built backend sends it (api-endpoints.md, "Session envelope").
const REFERENCE_SESSION = {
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
};

describe('parseSessionEnvelope', () => {
  test('a complete session body is returned typed', () => {
    const envelope = parseSessionEnvelope(REFERENCE_SESSION);

    expect(envelope.sessionId).toBe('a1b2c3d4e5f60718293a4b5c6d7e8f90');
    expect(envelope.state.movesRemaining).toBe(6);
    expect(envelope.board.walls).toEqual([{ x: 1, y: 1 }]);
  });

  test('a body without a board is rejected (the backend always sends it since backend step 5)', () => {
    const withoutBoard = { ...REFERENCE_SESSION, board: undefined };

    expect(() => parseSessionEnvelope(withoutBoard)).toThrow('"board" must be an object');
  });

  test('a session body missing a field is rejected by parseSessionEnvelope', () => {
    const withoutState = { ...REFERENCE_SESSION, state: undefined };

    expect(() => parseSessionEnvelope(withoutState)).toThrow('"state" must be an object');
  });

  test('a body that is not an object is rejected', () => {
    expect(() => parseSessionEnvelope('oops')).toThrow('the body must be an object');
  });

  test('a wrong field type inside the state is rejected', () => {
    const badState = { ...REFERENCE_SESSION, state: { ...REFERENCE_SESSION.state, score: 'ten' } };

    expect(() => parseSessionEnvelope(badState)).toThrow('"score" must be a number');
  });
});
