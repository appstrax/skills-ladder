import type { LearnerSnapshot } from '@shared/learner-api';

import { PathCourse } from '../models';
import { xpFor } from '../utils/tier.util';
import { SessionStore } from './session.store';

type Store = InstanceType<typeof SessionStore>;

/** Test helper: the store's progress as the API would send it back. */
export function snapshotOf(store: Store, over: Partial<LearnerSnapshot> = {}): LearnerSnapshot {
  return {
    personality: store.personality(),
    characterId: store.characterId(),
    characterLook: store.characterLook(),
    pathId: store.pathId(),
    pathChosen: store.pathChosen(),
    onboarded: store.onboarded(),
    bonusXp: store.bonusXp(),
    dailyDoneOn: store.weeklyDoneOn(),
    companyDone: store.companyDone(),
    onboarding: store.onboardingProof(),
    companyOnboarded: store.companyOnboarded(),
    courseRecords: store.courseRecords(),
    enrolmentRequests: store.enrolmentRequests(),
    signedOff: store.signedOff(),
    stageRequests: store.stageRequests(),
    celebrations: { courses: store.pendingCelebrations(), rungs: store.pendingRungCelebrations() },
    foldedRungs: store.foldedRungs(),
    ...over,
  };
}

/**
 * Test helper: an admin verifies the learner's completion of `course`, and the learner's next
 * sync brings it in, the only way a course gets finished. Like the API, verifying queues the
 * course's path tree scene.
 */
export function finishVerified(store: Store, course: PathCourse): void {
  if (store.courseRecords()[course.id]?.progress === 100) return;
  const xp = xpFor(course.weight);
  const later = new Date(Date.now() + 60_000).toISOString();
  store.hydrate(
    snapshotOf(store, {
      bonusXp: store.bonusXp() + xp,
      celebrations: {
        courses: [...store.pendingCelebrations(), course.id],
        rungs: store.pendingRungCelebrations(),
      },
      courseRecords: {
        ...store.courseRecords(),
        [course.id]: {
          title: course.title,
          xp,
          progress: 100,
          finishedOn: later.slice(0, 10),
          completion: {
            id: 1,
            status: 'verified',
            submittedAt: later,
            proof: { kind: 'link', url: 'https://example.com/certificate' },
            review: { by: 'Ada Admin', at: later, note: '' },
            history: [],
          },
        },
      },
    })
  );
}
