import type { LearnerSnapshot } from '@shared/learner-api';

import { CareerPath, Milestone, PastDecision } from '../../../core/models';
import { sortedMilestones } from '../../../core/utils/path-progress.util';
import { findCourse } from '../../my-path/utils/ladder-edit.util';

/** How a past decision reads in the history lists. */
export const OUTCOME_LABEL: Record<PastDecision['outcome'], string> = {
  approved: 'approved',
  denied: 'denied',
  verified: 'verified',
  rejected: 'rejected',
  declined: 'declined',
};

export interface StageSummary extends Milestone {
  rungName: string;
}

/** A path at a glance: its size and its career stages in ladder order. */
export interface PathSummary {
  id: string;
  name: string;
  rungs: number;
  courses: number;
  stages: StageSummary[];
}

export function pathSummary(path: CareerPath): PathSummary {
  return {
    id: path.id,
    name: path.name,
    rungs: path.rungs.length,
    courses: path.rungs.reduce((sum, r) => sum + r.courses.length, 0),
    stages: sortedMilestones(path).map((m) => ({
      ...m,
      rungName: path.rungs[m.afterRung]?.name ?? '',
    })),
  };
}

/** Why the course can't go on that rung of the path, or null when it can. */
export function placementError(
  path: CareerPath | null,
  rungIndex: number,
  courseId: string | null
): string | null {
  if (!courseId) return 'Choose a course, or create a new one.';
  if (!path) return 'Choose a career path.';
  if (!path.rungs[rungIndex]) return 'Choose a rung on that path.';
  const at = findCourse(path, courseId);
  if (at) return `It's already on ${path.name}, rung ${at.ri + 1} (${path.rungs[at.ri].name}).`;
  return null;
}

/** A course in a learner's profile, with how it stands. */
export interface CourseLine {
  id: string;
  title: string;
  note: string;
}

/** A learner's courses by where they stand, for their profile. */
export function courseGroups(
  snapshot: LearnerSnapshot,
  titleOf: (courseId: string) => string
): { label: string; items: CourseLine[] }[] {
  const finished: CourseLine[] = [];
  const inReview: CourseLine[] = [];
  const inProgress: CourseLine[] = [];
  for (const [id, r] of Object.entries(snapshot.courseRecords)) {
    if (r.progress >= 100) {
      finished.push({ id, title: r.title, note: r.finishedOn ?? 'Starting progress' });
    } else if (r.completion?.status === 'pending') {
      inReview.push({ id, title: r.title, note: 'Waiting for verification' });
    } else {
      const rejected = r.completion?.status === 'rejected';
      inProgress.push({ id, title: r.title, note: rejected ? 'Proof rejected' : `${r.progress}%` });
    }
  }
  const requested = snapshot.enrolmentRequests
    .filter((r) => r.status === 'pending')
    .map((r) => ({ id: r.courseId, title: titleOf(r.courseId), note: `Asked ${r.requestedOn}` }));
  return [
    { label: 'Waiting for verification', items: inReview },
    { label: 'In progress', items: inProgress },
    { label: 'Requested', items: requested },
    { label: 'Finished', items: finished },
  ];
}
