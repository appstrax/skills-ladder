import { FIELD, GameStatus } from '../arcade/arcade.logic';

export { movePlayer, start } from '../arcade/arcade.logic';

export const MAX_LETTERS = 24;
export const LIVES = 3;
export const FALL_MS = 2500;
export const CATCH_RADIUS = 12;

export interface CatchState {
  letters: string[];
  next: number;
  letterX: number;
  letterY: number;
  playerX: number;
  misses: number;
  lives: number;
  status: GameStatus;
}

/** Deterministic drop lane (0 to 100) for a letter, shifting after each miss. */
export function laneFor(index: number, misses: number): number {
  return (index * 37 + misses * 23) % FIELD;
}

/** A game for the part of the email before the @ (the whole text if there is no @ yet). */
export function createCatchGame(email: string): CatchState {
  const at = email.indexOf('@');
  const local = at === -1 ? email : email.slice(0, at);
  return {
    letters: [...local].slice(0, MAX_LETTERS),
    next: 0,
    letterX: laneFor(0, 0),
    letterY: 0,
    playerX: FIELD / 2,
    misses: 0,
    lives: LIVES,
    status: 'ready',
  };
}

/** A fresh game for the same letters, waiting to be started. */
export function restart(state: CatchState): CatchState {
  return createCatchGame(state.letters.join(''));
}

export function tick(state: CatchState, dtMs: number): CatchState {
  if (state.status !== 'playing') return state;

  const letterY = state.letterY + (dtMs / FALL_MS) * FIELD;
  if (letterY < FIELD) return { ...state, letterY };

  if (Math.abs(state.letterX - state.playerX) <= CATCH_RADIUS) {
    const next = state.next + 1;
    return {
      ...state,
      next,
      letterX: laneFor(next, state.misses),
      letterY: 0,
      status: next >= state.letters.length ? 'locked' : 'playing',
    };
  }

  const misses = state.misses + 1;
  const lives = state.lives - 1;
  return {
    ...state,
    misses,
    lives,
    letterX: laneFor(state.next, misses),
    letterY: 0,
    status: lives > 0 ? 'playing' : 'over',
  };
}
