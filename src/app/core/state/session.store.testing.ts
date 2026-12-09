import type { LearnerSnapshot } from '@shared/learner-api';

import { PathCourse } from '../models';
import { latestDecisionAt } from '../utils/learner-news.util';
import { xpFor } from '../utils/tier.util';
import { SessionStore } from './session.store';

type Store = InstanceType<typeof SessionStore>;

/** Test helper: the store's progress as the API would send it back. */
export function snapshotOf(store: Store, over: Partial<LearnerSnapshot> = {}): LearnerSnapshot {
  return {
    personality: store.personality(),
    characterId: store.characterId(),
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
    ...over,
  };
}

/**
 * Test helper: an admin verifies the learner's completion of `course`, and the learner's next
 * sync brings it in, the only way a course gets finished.
 */
export function finishVerified(store: Store, course: PathCourse): void {
  if (store.courseRecords()[course.id]?.progress === 100) return;
  // A first sync, so the verification below counts as news.
  store.hydrate(snapshotOf(store));
  const xp = xpFor(course.weight);
  // Strictly after any decision already synced, or a second call in the same millisecond
  // wouldn't count as news.
  const synced = Date.parse(latestDecisionAt(snapshotOf(store))) || 0;
  const later = new Date(Math.max(Date.now() + 60_000, synced + 1)).toISOString();
  store.hydrate(
    snapshotOf(store, {
      bonusXp: store.bonusXp() + xp,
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
