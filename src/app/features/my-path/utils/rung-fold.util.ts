import { TreeRung } from '../models/path-tree.model';

/**
 * Which rungs start folded: the learner's saved choice, else every finished rung. A rung waiting for its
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
