import { ProgressState } from '../../../core/models';
import { Celebration, CelebrationScene } from '../models/celebration.model';
import { TreeCourseNode } from '../models/path-tree.model';

export const CELEBRATIONS: readonly Celebration[] = ['pacman', 'lumberjack', 'brawl'];

export const CELEBRATION_LABEL: Record<Celebration, string> = {
  pacman: 'Pac-Man',
  lumberjack: 'Lumberjack',
  brawl: 'Brawl',
};

/** Length of every scene. The keyframes in completion-celebration.scss are built on it. */
export const CELEBRATION_MS = 2600;
/** When the card turns gold: 80% in, where each scene's keyframes do their final beat. */
export const CELEBRATION_REVEAL_MS = CELEBRATION_MS * 0.8;
/** Cards in view together start this far apart, so they read as a run, not a pile-up. */
export const CELEBRATION_GAP_MS = 500;
/** How long a preview keeps its gold look before the card goes back to its real state. */
export const PREVIEW_HOLD_MS = 1500;

/** A finished rung's scene: Kong drops in, throws one barrel per course, then leaves. */
export const RUNG_INTRO_MS = 500;
export const BARREL_GAP_MS = 600;
/** Barrels roll at half their first speed (700ms), so they can be followed. */
export const BARREL_FLIGHT_MS = 1400;
export const RUNG_OUTRO_MS = 400;

/** Length of a rung scene with this many barrels. The keyframes in rung-celebration.scss use it. */
export function rungSceneMs(barrels: number): number {
  // The last barrel leaves at barrelDelayMs(barrels - 1) and lands BARREL_FLIGHT_MS later.
  return barrelDelayMs(barrels - 1) + BARREL_FLIGHT_MS + RUNG_OUTRO_MS;
}

/** When barrel `i` leaves Kong's hands, from the start of the scene. */
export function barrelDelayMs(i: number): number {
  return RUNG_INTRO_MS + i * BARREL_GAP_MS;
}

/** How the session names a rung waiting for its scene. */
export function rungKey(pathId: string, rungIndex: number): string {
  return `${pathId}:${rungIndex}`;
}

export function prefersReducedMotion(): boolean {
  return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

export function pickCelebration(random: () => number = Math.random): Celebration {
  return CELEBRATIONS[
    Math.min(Math.floor(random() * CELEBRATIONS.length), CELEBRATIONS.length - 1)
  ];
}

/** Milliseconds to wait before the next scene starts, given when the last one starts. */
export function nextStartDelay(lastStart: number | null, now: number): number {
  if (lastStart === null) return 0;
  return Math.max(0, lastStart + CELEBRATION_GAP_MS - now);
}

/**
 * How a card looks. A finished course waiting for, or in the middle of, its scene keeps its old
 * look until the reveal; a preview shows gold on any card at its reveal.
 */
export function cardLook(
  state: ProgressState,
  phase: CelebrationScene['phase'] | null,
  pending: boolean
): ProgressState {
  if (phase === 'reveal') return 'done';
  if (state === 'done' && (phase || pending)) return 'progress';
  return state;
}

/** The card an admin preview plays on: the next course, else the first unfinished, else the first. */
export function previewTargetId(
  courses: readonly Pick<TreeCourseNode, 'id' | 'next' | 'state'>[]
): string | null {
  const target =
    courses.find((c) => c.next) ?? courses.find((c) => c.state !== 'done') ?? courses[0];
  return target?.id ?? null;
}
