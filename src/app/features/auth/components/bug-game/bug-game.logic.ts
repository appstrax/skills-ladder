import { FIELD, GameStatus } from '../arcade/arcade.logic';
import type { Level } from '../power-bar/password-level';

export { movePlayer, start } from '../arcade/arcade.logic';
export type { Level };

export const MAX_BUGS = 20;
export const BULLET_MS = 900;
const HIT_Y = 8;
const BULLET_START_Y = 95;

export interface Perks {
  lives: number;
  /** Cooldown between shots. */
  fireMs: number;
  /** How long a bug takes to crawl from the top to the bottom. */
  fallMs: number;
  /** Time between bug arrivals. */
  spawnMs: number;
  /** How far (in field units) a bullet can be from a bug's lane and still hit it. */
  hitX: number;
}

/**
 * What the password's strength level earns the player. Only a very strong password (level 4,
 * 20+ characters) is comfortable; anything weaker is brutal: fast bugs arriving quickly, a slow
 * weapon and a narrow hit area, so even a perfect player cannot keep up.
 */
export function perksFor(level: Level): Perks {
  return (
    [
      { lives: 2, fireMs: 1200, fallMs: 2800, spawnMs: 400, hitX: 3 },
      { lives: 2, fireMs: 1100, fallMs: 3000, spawnMs: 400, hitX: 3 },
      { lives: 3, fireMs: 1000, fallMs: 3500, spawnMs: 450, hitX: 4 },
      { lives: 3, fireMs: 900, fallMs: 4000, spawnMs: 500, hitX: 4 },
      { lives: 5, fireMs: 300, fallMs: 10_000, spawnMs: 1200, hitX: 10 },
    ] as const
  )[level];
}

export interface Bug {
  id: number;
  x: number;
  y: number;
}

export interface Bullet {
  x: number;
  y: number;
}

export interface BugState {
  total: number;
  level: Level;
  spawned: number;
  squashed: number;
  bugs: Bug[];
  bullets: Bullet[];
  playerX: number;
  lives: number;
  fireMs: number;
  spawnMs: number;
  status: GameStatus;
}

/** Deterministic lane (5 to 95) for the nth bug. */
export const laneFor = (index: number): number => ((index * 37 + 11) % 90) + 5;

/**
 * One bug per password character. Only the length and the strength level go in: the game never
 * sees the password itself.
 */
export function createBugGame(length: number, level: Level): BugState {
  return {
    total: Math.min(MAX_BUGS, Math.max(1, length)),
    level,
    spawned: 0,
    squashed: 0,
    bugs: [],
    bullets: [],
    playerX: FIELD / 2,
    lives: perksFor(level).lives,
    fireMs: 0,
    spawnMs: perksFor(level).spawnMs,
    status: 'ready',
  };
}

/** A fresh game for the same password length and level, waiting to be started. */
export function restart(state: BugState): BugState {
  return createBugGame(state.total, state.level);
}

/** Fires a bullet straight up, unless the weapon is still cooling down. */
export function fire(state: BugState): BugState {
  if (state.status !== 'playing' || state.fireMs > 0) return state;
  return {
    ...state,
    bullets: [...state.bullets, { x: state.playerX, y: BULLET_START_Y }],
    fireMs: perksFor(state.level).fireMs,
  };
}

export function tick(state: BugState, dtMs: number): BugState {
  if (state.status !== 'playing') return state;

  const perks = perksFor(state.level);
  let { spawned, spawnMs } = state;
  const bugs = state.bugs.map((b) => ({ ...b, y: b.y + (dtMs / perks.fallMs) * FIELD }));
  spawnMs += dtMs;
  while (spawned < state.total && spawnMs >= perks.spawnMs) {
    bugs.push({ id: spawned, x: laneFor(spawned), y: 0 });
    spawned += 1;
    spawnMs -= perks.spawnMs;
  }

  // Bullets are checked along the whole stretch they travelled, so a long frame cannot skip a bug.
  let squashed = state.squashed;
  const bullets: Bullet[] = [];
  for (const b of state.bullets) {
    const y1 = b.y - (dtMs / BULLET_MS) * FIELD;
    const hit = bugs.findIndex(
      (bug) => Math.abs(bug.x - b.x) <= perks.hitX && bug.y >= y1 - HIT_Y && bug.y <= b.y + HIT_Y,
    );
    if (hit !== -1) {
      bugs.splice(hit, 1);
      squashed += 1;
    } else if (y1 >= 0) {
      bullets.push({ x: b.x, y: y1 });
    }
  }

  const standing = bugs.filter((bug) => bug.y < FIELD);
  const lives = state.lives - (bugs.length - standing.length);
  const status: BugState['status'] =
    lives <= 0
      ? 'over'
      : spawned >= state.total && standing.length === 0
        ? 'locked'
        : 'playing';

  return {
    ...state,
    spawned,
    spawnMs,
    squashed,
    bugs: standing,
    bullets,
    lives: Math.max(0, lives),
    fireMs: Math.max(0, state.fireMs - dtMs),
    status,
  };
}
