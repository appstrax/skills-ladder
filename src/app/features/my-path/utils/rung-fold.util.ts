import { TreeRung } from '../models/path-tree.model';

const KEY_PREFIX = 'skills-ladder.folded.';

/** The rungs this browser folded on a path; null when nothing usable is stored. */
export function readFolded(pathId: string): number[] | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY_PREFIX + pathId) ?? 'null');
    return Array.isArray(value) && value.every((i) => Number.isInteger(i)) ? value : null;
  } catch {
    return null;
  }
}

export function writeFolded(pathId: string, folded: Iterable<number>): void {
  try {
    localStorage.setItem(KEY_PREFIX + pathId, JSON.stringify([...folded]));
  } catch {
    // storage unavailable (private mode) – folds last until reload
  }
}

/**
 * Which rungs start folded: the stored choice, else every finished rung. A rung waiting for its
 * scene stays open so the scene can be seen.
 */
export function initialFolded(
  rungs: readonly Pick<TreeRung, 'index' | 'state'>[],
  stored: readonly number[] | null,
  pending: readonly number[]
): Set<number> {
  const folded = stored ?? rungs.filter((r) => r.state === 'done').map((r) => r.index);
  return new Set(folded.filter((i) => !pending.includes(i)));
}
