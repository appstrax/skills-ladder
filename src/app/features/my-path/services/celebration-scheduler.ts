import { DestroyRef, inject, Injectable, signal } from '@angular/core';

import { SessionStore } from '../../../core/state/session.store';
import { BarrelTarget } from '../components/rung-celebration/rung-celebration';
import { Celebration, CelebrationScene } from '../models/celebration.model';
import {
  CELEBRATION_MS,
  CELEBRATION_REVEAL_MS,
  nextStartDelay,
  pickCelebration,
  prefersReducedMotion,
  PREVIEW_HOLD_MS,
  rungSceneMs,
} from '../utils/celebration.util';

/**
 * Runs the finished-course animations for one path tree: one scene per card, starts spaced out,
 * and the course marked celebrated once its gold card is revealed. Also times the Kong scene for a
 * finished rung. Provide it on the tree view so its timers
 * end with the view.
 */
@Injectable()
export class CelebrationScheduler {
  private readonly session = inject(SessionStore);
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();
  /** Cards waiting for or playing a scene, so a card scrolling in and out isn't booked twice. */
  private readonly booked = new Set<string>();
  private lastStart: number | null = null;
  private readonly scenes = signal<ReadonlyMap<string, CelebrationScene>>(new Map());

  /** Scenes on screen now, by course id. */
  readonly playing = this.scenes.asReadonly();
  private readonly rungScenes = signal<ReadonlyMap<number, readonly BarrelTarget[]>>(new Map());
  /** Rung scenes on screen now: their barrels, by rung index. */
  readonly rungPlaying = this.rungScenes.asReadonly();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.timers.forEach(clearTimeout));
  }

  /** Celebrates a finished course whose card has come into view. */
  celebrate(courseId: string): void {
    if (this.booked.has(courseId)) return;
    if (prefersReducedMotion()) {
      this.session.markCelebrated(courseId);
      return;
    }
    this.book(courseId, pickCelebration(), false);
  }

  /** Plays a scene on any card for admins to check, leaving progress alone. */
  preview(courseId: string, kind: Celebration): void {
    if (!this.booked.has(courseId)) this.book(courseId, kind, true);
  }

  /** Plays Kong's scene over a rung, then calls `done`; at once under reduced motion. */
  celebrateRung(rungIndex: number, barrels: readonly BarrelTarget[], done: () => void): void {
    if (this.rungScenes().has(rungIndex)) return;
    if (prefersReducedMotion()) {
      done();
      return;
    }
    this.rungScenes.update((s) => new Map(s).set(rungIndex, barrels));
    this.after(rungSceneMs(barrels.length), () => {
      this.rungScenes.update((s) => {
        const next = new Map(s);
        next.delete(rungIndex);
        return next;
      });
      done();
    });
  }

  private book(courseId: string, kind: Celebration, preview: boolean): void {
    this.booked.add(courseId);
    const now = Date.now();
    const delay = nextStartDelay(this.lastStart, now);
    this.lastStart = now + delay;
    this.after(delay, () => {
      // Reduced motion still shows a preview's gold result, just without the scene.
      const still = prefersReducedMotion();
      this.show(courseId, { kind, phase: still ? 'reveal' : 'scene' });
      if (!still) {
        this.after(CELEBRATION_REVEAL_MS, () => {
          this.show(courseId, { kind, phase: 'reveal' });
          // The payoff has been seen, so leaving now shouldn't replay it next visit.
          if (!preview) this.session.markCelebrated(courseId);
        });
      }
      const sceneMs = still ? 0 : CELEBRATION_MS;
      this.after(preview ? sceneMs + PREVIEW_HOLD_MS : sceneMs, () => this.end(courseId));
    });
  }

  private show(courseId: string, scene: CelebrationScene): void {
    this.scenes.update((s) => new Map(s).set(courseId, scene));
  }

  private end(courseId: string): void {
    this.booked.delete(courseId);
    this.scenes.update((s) => {
      const next = new Map(s);
      next.delete(courseId);
      return next;
    });
  }

  private after(ms: number, run: () => void): void {
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      run();
    }, ms);
    this.timers.add(timer);
  }
}
