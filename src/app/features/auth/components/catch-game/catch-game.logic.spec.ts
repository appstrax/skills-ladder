import { describe, expect, it } from 'vitest';

import {
  CATCH_RADIUS,
  FALL_MS,
  LIVES,
  MAX_LETTERS,
  CatchState,
  createCatchGame,
  movePlayer,
  restart,
  start,
  tick,
} from './catch-game.logic';

/** A game that has been started with the player parked away from the falling letter. */
const playing = (email: string): CatchState => start(createCatchGame(email));
const under = (s: CatchState): CatchState => ({ ...s, playerX: s.letterX });
const away = (s: CatchState): CatchState => ({
  ...s,
  playerX: s.letterX > 50 ? s.letterX - (CATCH_RADIUS + 40) : s.letterX + CATCH_RADIUS + 40,
});

describe('catch game setup', () => {
  it('uses only the letters before the @', () => {
    expect(createCatchGame('jane@appstrax.tech').letters).toEqual(['j', 'a', 'n', 'e']);
    expect(createCatchGame('a.b_c@appstrax.tech').letters).toEqual(['a', '.', 'b', '_', 'c']);
  });

  it('uses the whole text when there is no @ yet', () => {
    expect(createCatchGame('jane').letters).toEqual(['j', 'a', 'n', 'e']);
  });

  it('uses at most MAX_LETTERS letters of a very long address', () => {
    expect(createCatchGame(`${'x'.repeat(64)}@appstrax.tech`).letters).toHaveLength(MAX_LETTERS);
  });

  it('waits to be started and has all its lives', () => {
    const s = createCatchGame('jane@appstrax.tech');
    expect(s.status).toBe('ready');
    expect(s.lives).toBe(LIVES);
  });

  it('does not fall until it is started', () => {
    const s = createCatchGame('jane@appstrax.tech');
    expect(tick(s, FALL_MS * 3)).toBe(s);
  });

  it('starts once, and starting a running game changes nothing', () => {
    const s = start(createCatchGame('jane@appstrax.tech'));
    expect(s.status).toBe('playing');
    expect(start(s)).toBe(s);
  });
});

describe('catch game rules', () => {
  it('keeps the player inside the field', () => {
    let s = playing('ab');
    for (let i = 0; i < 20; i++) s = movePlayer(s, -1);
    expect(s.playerX).toBe(0);
    for (let i = 0; i < 40; i++) s = movePlayer(s, 1);
    expect(s.playerX).toBe(100);
  });

  it('catches a letter when the player is under it', () => {
    const s0 = playing('ab');
    const s = tick(under(s0), FALL_MS);
    expect(s.next).toBe(1);
    expect(s.letterY).toBe(0);
    expect(s.lives).toBe(LIVES);
  });

  it('costs a life for a missed letter and re-drops the same letter from a new lane', () => {
    const s0 = playing('ab');
    const s = tick(away(s0), FALL_MS);
    expect(s.next).toBe(0);
    expect(s.lives).toBe(LIVES - 1);
    expect(s.letterX).not.toBe(s0.letterX);
    expect(s.letterY).toBe(0);
    expect(s.status).toBe('playing');
  });

  it('is game over when the last life is lost, and then ignores time', () => {
    let s = playing('abcd');
    for (let i = 0; i < LIVES; i++) s = tick(away(s), FALL_MS);
    expect(s.lives).toBe(0);
    expect(s.status).toBe('over');
    expect(tick(s, FALL_MS)).toBe(s);
  });

  it('still locks if the last letter is caught on the last life', () => {
    let s = playing('ab');
    for (let i = 0; i < LIVES - 1; i++) s = tick(away(s), FALL_MS);
    s = tick(under(s), FALL_MS);
    s = tick(under(s), FALL_MS);
    expect(s.status).toBe('locked');
    expect(s.lives).toBe(1);
  });

  it('locks after the last letter is caught and then ignores time', () => {
    let s = playing('ab');
    for (let i = 0; i < 2; i++) s = tick(under(s), FALL_MS);
    expect(s.status).toBe('locked');
    expect(tick(s, FALL_MS)).toBe(s);
  });

  it('catches a repeated letter once per drop', () => {
    let s = playing('aa');
    s = tick(under(s), FALL_MS);
    expect(s.next).toBe(1);
    expect(s.status).toBe('playing');
    s = tick(under(s), FALL_MS);
    expect(s.next).toBe(2);
    expect(s.status).toBe('locked');
  });

  it('restart gives a fresh game for the same letters, waiting to be started', () => {
    let s = playing('abcd');
    for (let i = 0; i < LIVES; i++) s = tick(away(s), FALL_MS);
    const again = restart(s);
    expect(again.status).toBe('ready');
    expect(again.lives).toBe(LIVES);
    expect(again.letters).toEqual(['a', 'b', 'c', 'd']);
    expect(again.next).toBe(0);
  });
});
