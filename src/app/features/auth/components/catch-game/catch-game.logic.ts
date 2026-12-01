export const MAX_LETTERS = 24;
export const FALL_MS = 2500;
export const PLAYER_STEP = 10;
export const CATCH_RADIUS = 12;

const FIELD = 100;

export interface CatchState {
  letters: string[];
  next: number;
  letterX: number;
  letterY: number;
  playerX: number;
  misses: number;
  status: 'playing' | 'locked';
}

/** Deterministic drop lane (0 to 100) for a letter, shifting after each miss. */
export function laneFor(index: number, misses: number): number {
  return (index * 37 + misses * 23) % FIELD;
}

export function createCatchGame(email: string): CatchState {
  return {
    letters: [...email].slice(0, MAX_LETTERS),
    next: 0,
    letterX: laneFor(0, 0),
    letterY: 0,
    playerX: FIELD / 2,
    misses: 0,
    status: 'playing',
  };
}

export function movePlayer(state: CatchState, dir: -1 | 1): CatchState {
  const playerX = Math.min(FIELD, Math.max(0, state.playerX + dir * PLAYER_STEP));
  return { ...state, playerX };
}

export function tick(state: CatchState, dtMs: number): CatchState {
  if (state.status === 'locked') return state;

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
  return { ...state, misses, letterX: laneFor(state.next, misses), letterY: 0 };
}
