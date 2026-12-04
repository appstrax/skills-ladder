import { describe, expect, it } from 'vitest';

import {
  COLS,
  GHOST_MIN_MS,
  GHOST_NAMES,
  GHOST_START_MS,
  LIVES,
  MAX_LETTERS,
  MAZE,
  PacmanState,
  ROWS,
  STEP_MS,
  advance,
  createPacmanGame,
  ghostIntervalMs,
  restart,
  setDirection,
  stepTowards,
} from './pacman-game.logic';

const isWall = (x: number, y: number) => MAZE[y]?.[x] === '#';
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

/** A state with the ghosts parked far from Pac-Man so tests of eating are not disturbed. */
function calm(username: string): PacmanState {
  const s = createPacmanGame(username);
  return { ...s, ghosts: [{ x: 1, y: 1 }, { x: 13, y: 5 }] };
}

describe('pacman maze and pellets', () => {
  it('has a rectangular maze with a walled border and an open start tile', () => {
    expect(MAZE).toHaveLength(ROWS);
    for (const row of MAZE) expect(row).toHaveLength(COLS);
    for (let x = 0; x < COLS; x++) expect(isWall(x, 0) && isWall(x, ROWS - 1)).toBe(true);
    const s = createPacmanGame('jane');
    expect(isWall(s.x, s.y)).toBe(false);
  });

  it('places one pellet per letter on open tiles, capped at MAX_LETTERS', () => {
    const s = createPacmanGame('jane_d');
    expect(s.letters).toEqual(['j', 'a', 'n', 'e', '_', 'd']);
    expect(s.pellets).toHaveLength(6);
    for (const p of s.pellets) expect(isWall(p.x, p.y)).toBe(false);
    expect(new Set(s.pellets.map((p) => `${p.x},${p.y}`)).size).toBe(6);
    expect(createPacmanGame('x'.repeat(50)).letters).toHaveLength(MAX_LETTERS);
  });

  it('never puts a pellet on the start tile', () => {
    const s = createPacmanGame('abcdefghijklmnopqrst');
    expect(s.pellets.some((p) => p.x === s.x && p.y === s.y)).toBe(false);
  });

  it('keeps every open tile connected so every letter can be reached', () => {
    const seen = new Set<string>();
    const start = createPacmanGame('a');
    const queue = [[start.x, start.y]];
    while (queue.length) {
      const [x, y] = queue.pop() as number[];
      const key = `${x},${y}`;
      if (seen.has(key) || isWall(x, y)) continue;
      seen.add(key);
      queue.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
    const open = MAZE.join('').split('').filter((c) => c !== '#').length;
    expect(seen.size).toBe(open);
    expect(open).toBeGreaterThanOrEqual(MAX_LETTERS + 1);
  });
});

describe('pacman movement', () => {
  it('moves one tile per STEP_MS and not before', () => {
    let s = setDirection(calm('ab'), 'right');
    const x = s.x;
    s = advance(s, STEP_MS - 1);
    expect(s.x).toBe(x);
    s = advance(s, 1);
    expect(s.x).toBe(x + 1);
  });

  it('stops at a wall instead of walking through it', () => {
    let s = setDirection(calm('ab'), 'up');
    s = advance(s, STEP_MS * 5);
    expect(isWall(s.x, s.y)).toBe(false);
    expect(s.y).toBe(3);
  });

  it('eats a pellet by walking onto it and locks once all are eaten', () => {
    let s = calm('a');
    const target = s.pellets[0];
    const approach = [
      ['right', -1, 0],
      ['left', 1, 0],
      ['down', 0, -1],
      ['up', 0, 1],
    ] as const;
    const [dir, dx, dy] = approach.find(([, ox, oy]) => !isWall(target.x + ox, target.y + oy))!;
    s = { ...s, x: target.x + dx, y: target.y + dy, dir, ghosts: [] };
    s = advance(s, STEP_MS);
    expect(s.eaten).toBe(1);
    expect(s.pellets).toHaveLength(0);
    expect(s.status).toBe('locked');
  });

  it('ignores time once locked', () => {
    const s: PacmanState = { ...calm('a'), pellets: [], eaten: 1, status: 'locked' };
    expect(advance(s, 5000)).toBe(s);
  });
});

describe('ghosts', () => {
  it('start on open tiles, well away from Pac-Man', () => {
    const s = createPacmanGame('jane');
    expect(s.ghosts).toHaveLength(2);
    for (const g of s.ghosts) {
      expect(isWall(g.x, g.y)).toBe(false);
      expect(dist(g, s)).toBeGreaterThanOrEqual(5);
    }
  });

  it('are named after the system defences, one name per ghost', () => {
    const s = createPacmanGame('jane');
    expect(GHOST_NAMES.length).toBeGreaterThanOrEqual(s.ghosts.length);
    expect(GHOST_NAMES.slice(0, 2)).toEqual(['Firewall', 'Antivirus']);
  });

  it('start slow and reach the minimum interval when the last letter is eaten', () => {
    const s = createPacmanGame('abcd');
    expect(ghostIntervalMs(s)).toBe(GHOST_START_MS);
    expect(ghostIntervalMs({ ...s, eaten: 4 })).toBe(GHOST_MIN_MS);
  });

  it('get faster with every letter eaten', () => {
    const s = createPacmanGame('abcdef');
    const intervals = [0, 1, 2, 3, 4, 5].map((eaten) => ghostIntervalMs({ ...s, eaten }));
    for (let i = 1; i < intervals.length; i++) expect(intervals[i]).toBeLessThan(intervals[i - 1]);
    expect(intervals.every((v) => v >= GHOST_MIN_MS && v <= GHOST_START_MS)).toBe(true);
  });

  it('speed up right after Pac-Man eats a letter', () => {
    let s = calm('ab');
    const target = s.pellets[0];
    const approach = [
      ['right', -1, 0],
      ['left', 1, 0],
      ['down', 0, -1],
      ['up', 0, 1],
    ] as const;
    const [dir, dx, dy] = approach.find(([, ox, oy]) => !isWall(target.x + ox, target.y + oy))!;
    s = { ...s, x: target.x + dx, y: target.y + dy, dir };
    const before = ghostIntervalMs(s);
    s = advance(s, STEP_MS);
    expect(s.eaten).toBe(1);
    expect(ghostIntervalMs(s)).toBeLessThan(before);
  });

  it('move one tile along the shortest path towards Pac-Man once per interval', () => {
    const s = { ...calm('ab'), dir: 'up' as const, ghosts: [{ x: 1, y: 3 }, { x: 1, y: 3 }] };
    const next = advance(s, GHOST_START_MS);
    expect(dist(next.ghosts[0], s)).toBe(dist(s.ghosts[0], s) - 1);
    expect(dist(next.ghosts[0], s.ghosts[0])).toBe(1);
  });

  it('never walk through walls', () => {
    let s = setDirection(createPacmanGame('abcdef'), 'right');
    for (let i = 0; i < 200 && s.status === 'playing'; i++) {
      s = advance(s, 40);
      for (const g of s.ghosts) expect(isWall(g.x, g.y)).toBe(false);
    }
  });
});

describe('ghost pathfinding', () => {
  const open: { x: number; y: number }[] = [];
  MAZE.forEach((row, y) => [...row].forEach((c, x) => c !== '#' && open.push({ x, y })));

  /** Shortest walking distance, found independently with a plain breadth-first search. */
  function distance(a: { x: number; y: number }, b: { x: number; y: number }): number {
    const seen = new Map<string, number>([[`${a.x},${a.y}`, 0]]);
    const queue = [a];
    for (let i = 0; i < queue.length; i++) {
      const t = queue[i];
      const d = seen.get(`${t.x},${t.y}`) as number;
      if (t.x === b.x && t.y === b.y) return d;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = { x: t.x + dx, y: t.y + dy };
        if (isWall(n.x, n.y) || seen.has(`${n.x},${n.y}`)) continue;
        seen.set(`${n.x},${n.y}`, d + 1);
        queue.push(n);
      }
    }
    return Infinity;
  }

  it('takes one open tile per step and always gets closer, from every tile to every tile', () => {
    for (const from of open) {
      for (const to of open) {
        const next = stepTowards(from, to);
        if (from.x === to.x && from.y === to.y) {
          expect(next).toEqual(from);
          continue;
        }
        expect(dist(from, next)).toBe(1);
        expect(isWall(next.x, next.y)).toBe(false);
        expect(distance(next, to)).toBe(distance(from, to) - 1);
      }
    }
  });

  it('stays put when asked to head for a wall it cannot reach', () => {
    const from = { x: 7, y: 3 };
    expect(stepTowards(from, { x: 0, y: 0 })).toEqual(from);
  });
});

describe('waiting for the player', () => {
  it('moves nothing until an arrow key has been pressed', () => {
    const s = createPacmanGame('jane');
    expect(advance(s, 10_000)).toBe(s);
  });

  it('starts everything once a direction is chosen', () => {
    const s = advance(setDirection(createPacmanGame('jane'), 'right'), GHOST_START_MS);
    expect(s.ghosts).not.toEqual(createPacmanGame('jane').ghosts);
  });

  it('waits for the next arrow key after a life is lost', () => {
    const base = calm('abc');
    const hit = advance(
      { ...base, dir: 'right', ghosts: [{ x: base.x + 1, y: base.y }, { x: 13, y: 5 }] },
      STEP_MS,
    );
    expect(hit.lives).toBe(LIVES - 1);
    expect(advance(hit, 10_000)).toBe(hit);
  });
});

describe('getting caught', () => {
  const caught = (): PacmanState => {
    const s = calm('abc');
    return { ...s, ghosts: [{ x: s.x + 1, y: s.y }, { x: 13, y: 5 }], dir: 'right' };
  };

  it('costs a life, sends everyone back to start and keeps the pellets already eaten', () => {
    const base = caught();
    const s = advance({ ...base, eaten: 1, pellets: base.pellets.slice(1) }, STEP_MS);
    expect(s.lives).toBe(LIVES - 1);
    expect(s.status).toBe('playing');
    const fresh = createPacmanGame('abc');
    expect([s.x, s.y]).toEqual([fresh.x, fresh.y]);
    expect(s.ghosts).toEqual(fresh.ghosts);
    expect(s.eaten).toBe(1);
    expect(s.pellets).toHaveLength(2);
  });

  it('ends the game when the last life is lost, and then ignores time', () => {
    const s = advance({ ...caught(), lives: 1 }, STEP_MS);
    expect(s.lives).toBe(0);
    expect(s.status).toBe('over');
    expect(advance(s, 5000)).toBe(s);
  });

  it('is skipped when the last letter is eaten on the same move: the player wins', () => {
    const s0 = calm('a');
    const target = s0.pellets[0];
    const approach = [
      ['right', -1, 0],
      ['left', 1, 0],
      ['down', 0, -1],
      ['up', 0, 1],
    ] as const;
    const [dir, dx, dy] = approach.find(([, ox, oy]) => !isWall(target.x + ox, target.y + oy))!;
    const s = advance(
      { ...s0, x: target.x + dx, y: target.y + dy, dir, ghosts: [{ x: target.x, y: target.y }] },
      STEP_MS,
    );
    expect(s.status).toBe('locked');
    expect(s.lives).toBe(LIVES);
  });

  it('restart gives a fresh game for the same username with all lives back', () => {
    const over = advance({ ...caught(), lives: 1 }, STEP_MS);
    const s = restart(over);
    expect(s.status).toBe('playing');
    expect(s.lives).toBe(LIVES);
    expect(s.letters).toEqual(['a', 'b', 'c']);
    expect(s.eaten).toBe(0);
    expect(s.pellets).toHaveLength(3);
  });
});
