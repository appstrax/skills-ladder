import { describe, expect, it } from 'vitest';

import {
  CATCH_RADIUS,
  FALL_MS,
  MAX_LETTERS,
  createCatchGame,
  movePlayer,
  tick,
} from './catch-game.logic';

describe('catch game rules', () => {
  it('turns the email into the letters to catch', () => {
    expect(createCatchGame('a@b.co').letters).toEqual(['a', '@', 'b', '.', 'c', 'o']);
  });

  it('uses at most MAX_LETTERS letters of a long email', () => {
    expect(createCatchGame('x'.repeat(100)).letters).toHaveLength(MAX_LETTERS);
  });

  it('keeps the player inside the field', () => {
    let s = createCatchGame('ab');
    for (let i = 0; i < 20; i++) s = movePlayer(s, -1);
    expect(s.playerX).toBe(0);
    for (let i = 0; i < 40; i++) s = movePlayer(s, 1);
    expect(s.playerX).toBe(100);
  });

  it('catches a letter when the player is under it', () => {
    const s0 = createCatchGame('ab');
    const s = tick({ ...s0, playerX: s0.letterX }, FALL_MS);
    expect(s.next).toBe(1);
    expect(s.letterY).toBe(0);
    expect(s.misses).toBe(0);
  });

  it('counts a miss and re-drops the same letter from a new lane', () => {
    const s0 = createCatchGame('ab');
    const far = s0.letterX > 50 ? s0.letterX - (CATCH_RADIUS + 40) : s0.letterX + CATCH_RADIUS + 40;
    const s = tick({ ...s0, playerX: far }, FALL_MS);
    expect(s.next).toBe(0);
    expect(s.misses).toBe(1);
    expect(s.letterX).not.toBe(s0.letterX);
    expect(s.letterY).toBe(0);
  });

  it('locks after the last letter is caught', () => {
    let s = createCatchGame('ab');
    for (let i = 0; i < 2; i++) s = tick({ ...s, playerX: s.letterX }, FALL_MS);
    expect(s.status).toBe('locked');
  });

  it('ignores ticks once locked', () => {
    let s = createCatchGame('a');
    s = tick({ ...s, playerX: s.letterX }, FALL_MS);
    expect(tick(s, FALL_MS)).toBe(s);
  });

  it('catches a repeated letter once per drop', () => {
    let s = createCatchGame('aa');
    s = tick({ ...s, playerX: s.letterX }, FALL_MS);
    expect(s.next).toBe(1);
    expect(s.status).toBe('playing');
    s = tick({ ...s, playerX: s.letterX }, FALL_MS);
    expect(s.next).toBe(2);
    expect(s.status).toBe('locked');
  });
});
