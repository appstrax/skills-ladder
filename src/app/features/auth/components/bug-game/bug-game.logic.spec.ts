import { describe, expect, it } from 'vitest';

import {
  BULLET_MS,
  BugState,
  Level,
  MAX_BUGS,
  createBugGame,
  fire,
  movePlayer,
  perksFor,
  restart,
  start,
  tick,
} from './bug-game.logic';

const playing = (length = 5, level: Level = 2): BugState => start(createBugGame(length, level));

/** A playing game with exactly one bug and nothing left to spawn. */
function oneBug(over: Partial<BugState> = {}, bug = { x: 50, y: 50 }): BugState {
  return {
    ...playing(1, 2),
    spawned: 1,
    bugs: [{ id: 0, ...bug }],
    ...over,
  };
}

describe('password perks', () => {
  it('give a stronger password more lives and a faster fire rate', () => {
    const levels = [0, 1, 2, 3, 4] as const;
    for (let i = 1; i < levels.length; i++) {
      const lo = perksFor(levels[i - 1]);
      const hi = perksFor(levels[i]);
      expect(hi.lives).toBeGreaterThanOrEqual(lo.lives);
      expect(hi.fireMs).toBeLessThanOrEqual(lo.fireMs);
    }
    expect(perksFor(4).lives).toBeGreaterThan(perksFor(1).lives);
    expect(perksFor(4).fireMs).toBeLessThan(perksFor(1).fireMs);
  });

  it('always leaves at least 2 lives, even for the weakest password', () => {
    expect(perksFor(0).lives).toBeGreaterThanOrEqual(2);
  });
});

describe('bug game setup', () => {
  it('has one bug per password character, at least 1 and at most MAX_BUGS', () => {
    expect(createBugGame(6, 2).total).toBe(6);
    expect(createBugGame(0, 0).total).toBe(1);
    expect(createBugGame(500, 4).total).toBe(MAX_BUGS);
  });

  it('starts waiting, with the perks for the password level and nothing on screen', () => {
    const s = createBugGame(6, 4);
    expect(s.status).toBe('ready');
    expect(s.lives).toBe(perksFor(4).lives);
    expect(s.bugs).toEqual([]);
    expect(s.bullets).toEqual([]);
  });

  it('does nothing until it is started', () => {
    const s = createBugGame(6, 2);
    expect(tick(s, 5000)).toBe(s);
    expect(fire(s)).toBe(s);
    expect(start(start(s)).status).toBe('playing');
  });
});

describe('bugs', () => {
  it('arrive one at a time and never more than the password length', () => {
    let s = playing(3, 2);
    s = tick(s, 1);
    expect(s.bugs).toHaveLength(1);
    s = tick(s, perksFor(2).spawnMs);
    expect(s.spawned).toBe(2);
    s = tick(s, perksFor(2).spawnMs * 10);
    expect(s.spawned).toBe(3);
  });

  it('crawl down the screen and cost a life when they reach the bottom', () => {
    const s0 = oneBug({}, { x: 50, y: 99 });
    const s = tick(s0, perksFor(2).fallMs / 50);
    expect(s.bugs).toHaveLength(0);
    expect(s.lives).toBe(s0.lives - 1);
  });

  it('are game over when the last life is lost, and then ignore time', () => {
    const s = tick(oneBug({ lives: 1 }, { x: 50, y: 99 }), perksFor(2).fallMs / 50);
    expect(s.lives).toBe(0);
    expect(s.status).toBe('over');
    expect(tick(s, 5000)).toBe(s);
  });
});

describe('difficulty depends heavily on password strength', () => {
  const levels = [0, 1, 2, 3, 4] as const;

  it('gives a stronger password slower bugs, wider hits, more lives and a faster weapon', () => {
    for (let i = 1; i < levels.length; i++) {
      const lo = perksFor(levels[i - 1]);
      const hi = perksFor(levels[i]);
      expect(hi.fallMs).toBeGreaterThanOrEqual(lo.fallMs);
      expect(hi.spawnMs).toBeGreaterThanOrEqual(lo.spawnMs);
      expect(hi.hitX).toBeGreaterThanOrEqual(lo.hitX);
      expect(hi.lives).toBeGreaterThanOrEqual(lo.lives);
      expect(hi.fireMs).toBeLessThanOrEqual(lo.fireMs);
    }
  });

  it('makes the very strong level far easier than the next one down', () => {
    expect(perksFor(4).fallMs).toBeGreaterThanOrEqual(perksFor(3).fallMs * 2);
    expect(perksFor(4).spawnMs).toBeGreaterThanOrEqual(perksFor(3).spawnMs * 2);
    expect(perksFor(4).fireMs).toBeLessThanOrEqual(perksFor(3).fireMs / 2);
  });

  it('gives the player a comfortable 8 seconds before a bug reaches the bottom at the top level', () => {
    let s = oneBug({ level: 4, lives: perksFor(4).lives }, { x: 50, y: 0 });
    for (let t = 0; t < 8000; t += 100) s = tick(s, 100);
    expect(s.bugs).toHaveLength(1);
    expect(s.lives).toBe(perksFor(4).lives);
  });

  it('forgives a shot that is a little off the lane only for a very strong password', () => {
    const shotAt = (level: Level) =>
      tick(
        fire(oneBug({ level, lives: perksFor(level).lives, playerX: 59 }, { x: 50, y: 60 })),
        BULLET_MS / 2,
      ).squashed;
    expect(shotAt(4)).toBe(1);
    expect(shotAt(2)).toBe(0);
  });

  /**
   * A perfect player: always stands exactly under the lowest bug and fires the instant the weapon
   * is ready. If even this player cannot win, a person cannot either.
   */
  function perfectPlayer(length: number, level: Level): BugState {
    let s = start(createBugGame(length, level));
    for (let t = 0; t < 180_000 && s.status === 'playing'; t += 25) {
      const target = [...s.bugs].sort((a, b) => b.y - a.y)[0];
      if (target) s = fire({ ...s, playerX: target.x });
      s = tick(s, 25);
    }
    return s;
  }

  it('lets a perfect player win with a very strong password (20 characters)', () => {
    expect(perfectPlayer(20, 4).status).toBe('locked');
  });

  it('makes even a perfect player lose with anything weaker', () => {
    expect(perfectPlayer(12, 2).status).toBe('over');
    expect(perfectPlayer(16, 3).status).toBe('over');
    expect(perfectPlayer(19, 3).status).toBe('over');
    expect(perfectPlayer(12, 1).status).toBe('over');
  });
});

describe('shooting', () => {
  it('fires a bullet from the player and then waits for the fire rate', () => {
    let s = movePlayer(playing(), 1);
    s = fire(s);
    expect(s.bullets).toHaveLength(1);
    expect(s.bullets[0].x).toBe(s.playerX);
    expect(fire(s).bullets).toHaveLength(1);
    s = tick(s, perksFor(2).fireMs);
    expect(fire(s).bullets.length).toBeGreaterThan(s.bullets.length);
  });

  it('lets a stronger password fire again sooner', () => {
    const canRefire = (level: Level, ms: number) => {
      const s = tick(fire(playing(5, level)), ms);
      return fire(s).bullets.length > s.bullets.length;
    };
    expect(canRefire(4, perksFor(4).fireMs)).toBe(true);
    expect(canRefire(1, perksFor(4).fireMs)).toBe(false);
  });

  it('squashes a bug the bullet reaches, removing both', () => {
    const s0 = oneBug({ playerX: 50 }, { x: 50, y: 60 });
    let s = fire(s0);
    s = tick(s, BULLET_MS / 2);
    expect(s.squashed).toBe(1);
    expect(s.bugs).toHaveLength(0);
    expect(s.bullets).toHaveLength(0);
  });

  it('misses a bug in another lane and drops off the top', () => {
    const s0 = oneBug({ playerX: 10 }, { x: 90, y: 60 });
    let s = fire(s0);
    s = tick(s, BULLET_MS * 2);
    expect(s.squashed).toBe(0);
    expect(s.bullets).toHaveLength(0);
  });

  it('keeps the player inside the field', () => {
    let s = playing();
    for (let i = 0; i < 20; i++) s = movePlayer(s, -1);
    expect(s.playerX).toBe(0);
    for (let i = 0; i < 40; i++) s = movePlayer(s, 1);
    expect(s.playerX).toBe(100);
  });
});

describe('winning', () => {
  it('locks when every bug has been squashed', () => {
    const s0 = oneBug({ playerX: 50 }, { x: 50, y: 60 });
    const s = tick(fire(s0), BULLET_MS / 2);
    expect(s.status).toBe('locked');
    expect(tick(s, 5000)).toBe(s);
  });

  it('also locks if the rest got through but lives are left', () => {
    const s = tick(oneBug({ lives: 3 }, { x: 50, y: 99 }), perksFor(2).fallMs / 50);
    expect(s.lives).toBe(2);
    expect(s.status).toBe('locked');
  });

  it('does not lock while bugs are still to arrive', () => {
    const s = tick(playing(3, 2), 1);
    expect(s.status).toBe('playing');
  });

  it('restart gives a fresh game for the same password length and level', () => {
    const over = tick(oneBug({ lives: 1 }, { x: 50, y: 99 }), perksFor(2).fallMs / 50);
    const s = restart(over);
    expect(s.status).toBe('ready');
    expect(s.lives).toBe(perksFor(2).lives);
    expect(s.total).toBe(1);
    expect(s.squashed).toBe(0);
  });
});
