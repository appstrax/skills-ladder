import { Injector } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { SessionStore } from '../../../core/state/session.store';
import {
  CELEBRATION_GAP_MS,
  CELEBRATION_MS,
  CELEBRATION_REVEAL_MS,
  CELEBRATIONS,
  PREVIEW_HOLD_MS,
} from '../utils/celebration.util';
import { CelebrationScheduler } from './celebration-scheduler';

describe('CelebrationScheduler', () => {
  let scheduler: CelebrationScheduler;
  let markCelebrated: ReturnType<typeof vi.fn>;
  let reducedMotion = false;

  function create(): CelebrationScheduler {
    const injector = Injector.create({
      providers: [CelebrationScheduler],
      parent: TestBed.inject(Injector),
    });
    return injector.get(CelebrationScheduler);
  }

  beforeEach(() => {
    vi.useFakeTimers();
    reducedMotion = false;
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: reducedMotion, media: query }));
    markCelebrated = vi.fn();
    TestBed.configureTestingModule({
      providers: [{ provide: SessionStore, useValue: { markCelebrated } }],
    });
    scheduler = create();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('plays a random scene and marks the course celebrated once gold is revealed', () => {
    scheduler.celebrate('a');
    vi.advanceTimersByTime(0);
    expect(CELEBRATIONS).toContain(scheduler.playing().get('a')?.kind);
    expect(scheduler.playing().get('a')?.phase).toBe('scene');
    expect(markCelebrated).not.toHaveBeenCalled();

    // Seen the payoff: leaving now shouldn't replay it next visit.
    vi.advanceTimersByTime(CELEBRATION_REVEAL_MS);
    expect(scheduler.playing().get('a')?.phase).toBe('reveal');
    expect(markCelebrated).toHaveBeenCalledWith('a');

    vi.advanceTimersByTime(CELEBRATION_MS - CELEBRATION_REVEAL_MS);
    expect(scheduler.playing().has('a')).toBe(false);
    expect(markCelebrated).toHaveBeenCalledTimes(1);
  });

  it('starts cards in view together one gap apart', () => {
    scheduler.celebrate('a');
    scheduler.celebrate('b');
    vi.advanceTimersByTime(0);
    expect(scheduler.playing().has('a')).toBe(true);
    expect(scheduler.playing().has('b')).toBe(false);

    vi.advanceTimersByTime(CELEBRATION_GAP_MS);
    expect(scheduler.playing().has('b')).toBe(true);
  });

  it('ignores a card asking again while it is booked', () => {
    scheduler.celebrate('a');
    scheduler.celebrate('a');
    vi.advanceTimersByTime(CELEBRATION_MS + CELEBRATION_GAP_MS);
    expect(markCelebrated).toHaveBeenCalledTimes(1);
  });

  it('skips the scene with reduced motion on', () => {
    reducedMotion = true;
    scheduler.celebrate('a');
    expect(markCelebrated).toHaveBeenCalledWith('a');
    vi.advanceTimersByTime(0);
    expect(scheduler.playing().size).toBe(0);
  });

  it('previews the chosen scene, holds gold, then lets go without touching progress', () => {
    scheduler.preview('a', 'lumberjack');
    vi.advanceTimersByTime(0);
    expect(scheduler.playing().get('a')).toEqual({ kind: 'lumberjack', phase: 'scene' });

    vi.advanceTimersByTime(CELEBRATION_MS);
    expect(scheduler.playing().get('a')?.phase).toBe('reveal');

    vi.advanceTimersByTime(PREVIEW_HOLD_MS);
    expect(scheduler.playing().has('a')).toBe(false);
    expect(markCelebrated).not.toHaveBeenCalled();
  });

  it('previews straight to the gold card with reduced motion on', () => {
    reducedMotion = true;
    scheduler.preview('a', 'brawl');
    vi.advanceTimersByTime(0);
    expect(scheduler.playing().get('a')?.phase).toBe('reveal');
    vi.advanceTimersByTime(PREVIEW_HOLD_MS);
    expect(scheduler.playing().has('a')).toBe(false);
  });

  it('can preview the same card again once the last preview ends', () => {
    scheduler.preview('a', 'pacman');
    vi.advanceTimersByTime(CELEBRATION_MS + PREVIEW_HOLD_MS);
    scheduler.preview('a', 'brawl');
    vi.advanceTimersByTime(CELEBRATION_GAP_MS);
    expect(scheduler.playing().get('a')?.kind).toBe('brawl');
  });

  it('stops its timers when its view goes away', () => {
    const injector = Injector.create({
      providers: [CelebrationScheduler],
      parent: TestBed.inject(Injector),
    });
    const owned = injector.get(CelebrationScheduler);
    owned.celebrate('a');
    vi.advanceTimersByTime(0);
    (injector as unknown as { destroy(): void }).destroy();
    vi.advanceTimersByTime(CELEBRATION_MS);
    expect(markCelebrated).not.toHaveBeenCalled();
  });

  describe('rungs', () => {
    const barrels = [
      { dx: -100, dy: 80 },
      { dx: 100, dy: 160 },
    ];

    it('plays a rung scene, then calls back once it is over', () => {
      const done = vi.fn();
      scheduler.celebrateRung(1, barrels, done);
      expect(scheduler.rungPlaying().get(1)).toEqual(barrels);

      vi.advanceTimersByTime(2899);
      expect(done).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(done).toHaveBeenCalledTimes(1);
      expect(scheduler.rungPlaying().has(1)).toBe(false);
    });

    it('ignores a rung that is already playing', () => {
      const done = vi.fn();
      scheduler.celebrateRung(1, barrels, done);
      scheduler.celebrateRung(1, barrels, done);
      vi.advanceTimersByTime(5000);
      expect(done).toHaveBeenCalledTimes(1);
    });

    it('skips the scene under reduced motion', () => {
      reducedMotion = true;
      const done = vi.fn();
      scheduler.celebrateRung(1, barrels, done);
      expect(done).toHaveBeenCalledTimes(1);
      expect(scheduler.rungPlaying().size).toBe(0);
    });
  });
});
