// Trust boundary: the browser checks every field it uses, so a wrong body gives a clear error, not a blank screen.
import type { Board, GameState, Position, SessionEnvelope, Treasure } from './types';

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function fail(what: string): never {
  throw new Error(`Unexpected session response: ${what}`);
}

function readString(source: JsonObject, field: string): string {
  const value = source[field];
  if (typeof value !== 'string') {
    return fail(`"${field}" must be text`);
  }
  return value;
}

function readNumber(source: JsonObject, field: string): number {
  const value = source[field];
  if (typeof value !== 'number') {
    return fail(`"${field}" must be a number`);
  }
  return value;
}

function readObject(source: JsonObject, field: string): JsonObject {
  const value = source[field];
  if (!isObject(value)) {
    return fail(`"${field}" must be an object`);
  }
  return value;
}

function readList(source: JsonObject, field: string): unknown[] {
  const value = source[field];
  if (!Array.isArray(value)) {
    return fail(`"${field}" must be a list`);
  }
  return value;
}

function toPosition(value: unknown, field: string): Position {
  if (!isObject(value)) {
    return fail(`"${field}" must be a position`);
  }
  return { x: readNumber(value, 'x'), y: readNumber(value, 'y') };
}

function toTreasure(value: unknown): Treasure {
  if (!isObject(value)) {
    return fail('a treasure must be an object');
  }
  return {
    id: readString(value, 'id'),
    x: readNumber(value, 'x'),
    y: readNumber(value, 'y'),
    value: readNumber(value, 'value'),
  };
}

function toGameState(value: JsonObject): GameState {
  const collected: string[] = [];
  for (const item of readList(value, 'collected')) {
    if (typeof item !== 'string') {
      return fail('"collected" must hold text');
    }
    collected.push(item);
  }
  return {
    position: toPosition(value['position'], 'position'),
    movesRemaining: readNumber(value, 'movesRemaining'),
    score: readNumber(value, 'score'),
    collected,
    status: readString(value, 'status'),
  };
}

function toBoard(value: JsonObject): Board {
  return {
    id: readString(value, 'id'),
    name: readString(value, 'name'),
    width: readNumber(value, 'width'),
    height: readNumber(value, 'height'),
    start: toPosition(value['start'], 'start'),
    walls: readList(value, 'walls').map((wall) => toPosition(wall, 'walls')),
    treasures: readList(value, 'treasures').map(toTreasure),
    exit: toPosition(value['exit'], 'exit'),
    initialMoves: readNumber(value, 'initialMoves'),
  };
}

/** Checks a board body (GET /api/boards/{id}) and returns it typed, or throws an Error that names the bad field. */
export function parseBoard(body: unknown): Board {
  if (!isObject(body)) {
    return fail('the board must be an object');
  }
  return toBoard(body);
}

/** Checks a session body from the API and returns it typed, or throws an Error that names the bad field. */
export function parseSessionEnvelope(body: unknown): SessionEnvelope {
  if (!isObject(body)) {
    return fail('the body must be an object');
  }
  return {
    sessionId: readString(body, 'sessionId'),
    boardId: readString(body, 'boardId'),
    state: toGameState(readObject(body, 'state')),
    board: toBoard(readObject(body, 'board')),
    id: readString(body, 'id'),
  };
}
