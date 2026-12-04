/** Pieces shared by the lock-in games' rules. */

/** The play field is 0 to 100 in both directions, whatever size the canvas is drawn at. */
export const FIELD = 100;
export const PLAYER_STEP = 10;

export type GameStatus = 'ready' | 'playing' | 'locked' | 'over';

/** Moves the player one step left or right, staying inside the field. */
export function movePlayer<S extends { playerX: number }>(state: S, dir: -1 | 1): S {
  return { ...state, playerX: Math.min(FIELD, Math.max(0, state.playerX + dir * PLAYER_STEP)) };
}

/** Begins a game that is waiting to start; any other status is left alone. */
export function start<S extends { status: GameStatus }>(state: S): S {
  return state.status === 'ready' ? { ...state, status: 'playing' } : state;
}
