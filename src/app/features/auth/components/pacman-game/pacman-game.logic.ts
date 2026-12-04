export type Direction = 'left' | 'right' | 'up' | 'down';

export const MAX_LETTERS = 20;
export const LIVES = 3;
/** Pac-Man moves one tile every STEP_MS. */
export const STEP_MS = 180;
/** Ghost move interval: slow at first, shrinking to the minimum as the letters are eaten. */
export const GHOST_START_MS = 450;
export const GHOST_MIN_MS = 200;

/** The ghosts are the system's defences, in the order the ghosts are listed. */
export const GHOST_NAMES: readonly string[] = ['Firewall', 'Antivirus'];

/** '#' is a wall, anything else is open floor. Every open tile is reachable from every other. */
export const MAZE: readonly string[] = [
  '###############',
  '#.............#',
  '#.##.#####.##.#',
  '#.............#',
  '#.##.#####.##.#',
  '#.............#',
  '###############',
];
export const ROWS = MAZE.length;
export const COLS = MAZE[0].length;

const START = { x: 7, y: 3 };
const GHOST_STARTS: readonly Tile[] = [
  { x: 1, y: 1 },
  { x: 13, y: 5 },
];
const OFFSETS: Record<Direction, [number, number]> = {
  left: [-1, 0],
  right: [1, 0],
  up: [0, -1],
  down: [0, 1],
};

const DIRECTIONS = Object.values(OFFSETS);

export interface Tile {
  x: number;
  y: number;
}

export interface Pellet extends Tile {
  letter: string;
}

export interface PacmanState {
  letters: string[];
  pellets: Pellet[];
  eaten: number;
  x: number;
  y: number;
  dir: Direction | null;
  ghosts: Tile[];
  lives: number;
  status: 'playing' | 'locked' | 'over';
  /** Time banked towards the next Pac-Man move and the next ghost move. */
  pacMs: number;
  ghostMs: number;
}

const isOpen = (x: number, y: number): boolean => MAZE[y]?.[x] !== undefined && MAZE[y][x] !== '#';

/** One pellet per username letter (at most MAX_LETTERS), spread evenly over the open tiles. */
export function createPacmanGame(username: string): PacmanState {
  const letters = [...username].slice(0, MAX_LETTERS);
  const tiles: Tile[] = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (isOpen(x, y) && !(x === START.x && y === START.y)) tiles.push({ x, y });
    }
  }
  const pellets = letters.map((letter, i) => ({
    ...tiles[Math.floor((i * tiles.length) / letters.length)],
    letter,
  }));
  return {
    letters,
    pellets,
    eaten: 0,
    ...START,
    dir: null,
    ghosts: GHOST_STARTS.map((g) => ({ ...g })),
    lives: LIVES,
    status: 'playing',
    pacMs: 0,
    ghostMs: 0,
  };
}

/** A fresh game for the same username, with all lives back. */
export function restart(state: PacmanState): PacmanState {
  return createPacmanGame(state.letters.join(''));
}

export function setDirection(state: PacmanState, dir: Direction): PacmanState {
  return { ...state, dir };
}

/** Milliseconds between ghost moves: linear from GHOST_START_MS down to GHOST_MIN_MS. */
export function ghostIntervalMs(state: PacmanState): number {
  const progress = state.eaten / Math.max(1, state.letters.length);
  return Math.round(GHOST_START_MS - (GHOST_START_MS - GHOST_MIN_MS) * Math.min(1, progress));
}

const tileIndex = (x: number, y: number): number => y * COLS + x;

/** For each target tile, the route table to it, built the first time that target is needed. */
const routeTables = new Map<number, Int16Array>();

/**
 * For every tile, the neighbouring tile that is one step closer to `target` (-1 if unreachable).
 * One breadth-first search outward from the target fills it in: the tile each tile was reached
 * from is its next step back towards the target. The maze never changes, so it is built once.
 */
function routesTo(target: number): Int16Array {
  let table = routeTables.get(target);
  if (table) return table;
  table = new Int16Array(COLS * ROWS).fill(-1);
  table[target] = target;
  const queue = [target];
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i];
    const cx = cur % COLS;
    const cy = Math.floor(cur / COLS);
    for (const [dx, dy] of DIRECTIONS) {
      if (!isOpen(cx + dx, cy + dy)) continue;
      const next = tileIndex(cx + dx, cy + dy);
      if (table[next] !== -1) continue;
      table[next] = cur;
      queue.push(next);
    }
  }
  routeTables.set(target, table);
  return table;
}

/** The tile one step from `from` along a shortest path to `to`, or `from` if there is none. */
export function stepTowards(from: Tile, to: Tile): Tile {
  if (!isOpen(from.x, from.y) || !isOpen(to.x, to.y)) return from;
  const next = routesTo(tileIndex(to.x, to.y))[tileIndex(from.x, from.y)];
  return next < 0 ? from : { x: next % COLS, y: Math.floor(next / COLS) };
}

/** Ghost 0 chases Pac-Man directly; the others aim a few tiles ahead of him when that is open. */
function targetFor(index: number, state: PacmanState): Tile {
  if (index === 0 || !state.dir) return { x: state.x, y: state.y };
  const [dx, dy] = OFFSETS[state.dir];
  const ahead = { x: state.x + dx * 3, y: state.y + dy * 3 };
  return isOpen(ahead.x, ahead.y) ? ahead : { x: state.x, y: state.y };
}

const caughtBy = (s: PacmanState) => s.ghosts.some((g) => g.x === s.x && g.y === s.y);

function loseLife(s: PacmanState): PacmanState {
  const lives = s.lives - 1;
  return {
    ...s,
    lives,
    x: START.x,
    y: START.y,
    dir: null,
    ghosts: GHOST_STARTS.map((g) => ({ ...g })),
    pacMs: 0,
    ghostMs: 0,
    status: lives > 0 ? 'playing' : 'over',
  };
}

function movePacman(s: PacmanState): PacmanState {
  if (!s.dir) return s;
  const [dx, dy] = OFFSETS[s.dir];
  const x = s.x + dx;
  const y = s.y + dy;
  if (!isOpen(x, y)) return s;

  const pellets = s.pellets.filter((p) => !(p.x === x && p.y === y));
  const eaten = s.eaten + (s.pellets.length - pellets.length);
  const moved = { ...s, x, y, pellets, eaten };
  if (pellets.length === 0) return { ...moved, status: 'locked' };
  return caughtBy(moved) ? loseLife(moved) : moved;
}

function moveGhosts(s: PacmanState): PacmanState {
  const ghosts = s.ghosts.map((g, i) => stepTowards(g, targetFor(i, s)));
  const moved = { ...s, ghosts };
  return caughtBy(moved) ? loseLife(moved) : moved;
}

/**
 * Moves the game on by `dtMs`: Pac-Man every STEP_MS, the ghosts every ghostIntervalMs.
 * Nothing moves until the player has chosen a direction (at the start and after a lost life).
 */
export function advance(state: PacmanState, dtMs: number): PacmanState {
  if (state.status !== 'playing' || !state.dir) return state;
  let s: PacmanState = { ...state, pacMs: state.pacMs + dtMs, ghostMs: state.ghostMs + dtMs };

  while (s.status === 'playing' && s.pacMs >= STEP_MS) {
    s = movePacman({ ...s, pacMs: s.pacMs - STEP_MS });
  }
  while (s.status === 'playing' && s.ghostMs >= ghostIntervalMs(s)) {
    s = moveGhosts({ ...s, ghostMs: s.ghostMs - ghostIntervalMs(s) });
  }
  return s;
}
