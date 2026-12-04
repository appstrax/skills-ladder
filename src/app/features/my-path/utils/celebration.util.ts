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
