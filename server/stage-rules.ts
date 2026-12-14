import type { Milestone, StoredLadder } from '@shared/catalogue';
import type { StageCourse } from '@shared/learner-api';

// When a career stage can be signed off. The same rules as the path tree's `milestoneReady`, so
// the drawer and the API agree: every course up to and including the stage's rung is finished,
// with an archived course left out unless the learner finished it.

/** What the learner has done, and the catalogue's courses by id. */
export interface StageProgress {
  courses: ReadonlyMap<string, { title: string; archived: boolean }>;
  finished: ReadonlySet<string>;
  signedOff: readonly string[];
}

export interface StageStatus {
  stage: Milestone;
  /** Every course up to the stage is finished. */
  ready: boolean;
  /** The first earlier stage on the path the learner doesn't hold; null when there's none. */
  waitingOn: string | null;
  courses: StageCourse[];
}

/** Where a learner stands with one stage; null when the stage isn't on the path. */
export function stageStatus(
  ladder: Pick<StoredLadder, 'rungs' | 'milestones'>,
  stageId: string,
  progress: StageProgress
): StageStatus | null {
  const stage = ladder.milestones.find((m) => m.id === stageId);
  if (!stage) return null;
  const courses = ladder.rungs
    .slice(0, stage.afterRung + 1)
    .flatMap((r) => r.courseIds)
    .map((id) => ({
      id,
      title: progress.courses.get(id)?.title ?? id,
      finished: progress.finished.has(id),
      archived: progress.courses.get(id)?.archived ?? true,
    }))
    .filter((c) => !c.archived || c.finished)
    .map(({ id, title, finished }) => ({ id, title, finished }));
  const earlier = [...ladder.milestones]
    .filter((m) => m.afterRung < stage.afterRung && !progress.signedOff.includes(m.id))
    .sort((a, b) => a.afterRung - b.afterRung);
  return {
    stage,
    ready: courses.every((c) => c.finished),
    waitingOn: earlier[0]?.title ?? null,
    courses,
  };
}
