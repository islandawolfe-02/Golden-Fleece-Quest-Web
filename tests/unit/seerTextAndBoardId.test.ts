import { describe, expect, test } from 'vitest';
import { describeAdvice } from '../../src/components/seerText';
import { boardIdFromUrl } from '../../src/game/boardIdFromUrl';

describe('boardIdFromUrl', () => {
  test('?boardId=reference gives the reference board (Q46)', () => {
    expect(boardIdFromUrl('?boardId=reference')).toBe('reference');
  });

  test('no parameter gives the random board', () => {
    expect(boardIdFromUrl('')).toBe('random-7x7');
  });

  test('any other value gives the random board, so the URL cannot pick an arbitrary id', () => {
    expect(boardIdFromUrl('?boardId=../../x')).toBe('random-7x7');
  });
});

describe('describeAdvice', () => {
  const east = { action: { type: 'move', direction: 'east' }, explanation: 'Go east.' };

  test('a model answer reads as the seer saying the direction', () => {
    expect(describeAdvice({ hint: east, source: 'model', requestId: 'r' })).toBe('The seer (model) says east: Go east.');
  });

  test('a fallback answer says the seer is unsure and keeps the label', () => {
    expect(describeAdvice({ hint: east, source: 'fallback', requestId: 'r' })).toBe(
      'The seer is unsure (fallback): east, Go east.',
    );
  });

  test('a null hint says there is no permitted move', () => {
    expect(describeAdvice({ hint: null, source: 'fallback', requestId: 'r' })).toBe(
      'The seer (fallback) sees no permitted move.',
    );
  });

  test('a hint in an unexpected shape says so instead of showing it', () => {
    expect(describeAdvice({ hint: { odd: true }, source: 'model', requestId: 'r' })).toBe(
      'The seer (model) gave an answer the game cannot read.',
    );
  });
});
