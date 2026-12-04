import { describe, expect, it } from 'vitest';

import type { LearnerSnapshot } from '@shared/learner-api';

import { CareerPath } from '../../../core/models';
import { courseGroups, pathSummary, placementError } from './admin-review.util';

const course = (id: string) =>
  ({ id, title: id }) as CareerPath['rungs'][number]['courses'][number];

const PATH = {
  id: 'p',
  name: 'Platform',
  rungs: [
    { name: 'Foundations', tagline: '', courses: [course('a'), course('b')] },
    { name: 'Scale', tagline: '', courses: [course('c')] },
  ],
  milestones: [
    { id: 'late', title: 'Lead', afterRung: 1, xp: 500 },
    { id: 'early', title: 'Engineer', afterRung: 0, xp: 250 },
  ],
} as CareerPath;

describe('pathSummary', () => {
  it('counts rungs and courses and lists stages in ladder order with their rung', () => {
    expect(pathSummary(PATH)).toMatchObject({
      rungs: 2,
      courses: 3,
      stages: [
        { id: 'early', rungName: 'Foundations' },
        { id: 'late', rungName: 'Scale' },
      ],
    });
  });
});

describe('placementError', () => {
  it('allows a course that is not on the path yet', () => {
    expect(placementError(PATH, 1, 'new')).toBeNull();
  });

  it('explains what is missing or already there', () => {
    expect(placementError(PATH, 0, null)).toMatch(/Choose a course/);
    expect(placementError(null, 0, 'new')).toMatch(/career path/);
    expect(placementError(PATH, 5, 'new')).toMatch(/rung/);
    expect(placementError(PATH, 1, 'b')).toBe("It's already on Platform, rung 1 (Foundations).");
  });
});

describe('courseGroups', () => {
  it('sorts a learner’s courses by where they stand', () => {
    const claim = (status: 'pending' | 'rejected') => ({
      id: 1,
      status,
      submittedAt: '',
      proof: { kind: 'link' as const, url: 'https://x.test' },
      review: null,
      history: [],
    });
    const snapshot = {
      courseRecords: {
        done: { title: 'Done', xp: 1, progress: 100, finishedOn: '2026-12-01' },
        seeded: { title: 'Seeded', xp: 1, progress: 100, finishedOn: null },
        waiting: {
          title: 'Waiting',
          xp: 1,
          progress: 0,
          finishedOn: null,
          completion: claim('pending'),
        },
        bounced: {
          title: 'Bounced',
          xp: 1,
          progress: 0,
          finishedOn: null,
          completion: claim('rejected'),
        },
        going: { title: 'Going', xp: 1, progress: 40, finishedOn: null },
      },
      enrolmentRequests: [
        { courseId: 'paid', status: 'pending', requestedOn: '2026-12-02' },
        { courseId: 'old', status: 'denied', requestedOn: '2026-11-02' },
      ],
    } as unknown as LearnerSnapshot;
    const groups = Object.fromEntries(
      courseGroups(snapshot, (id) => `Course ${id}`).map((g) => [
        g.label,
        g.items.map((i) => `${i.title}: ${i.note}`),
      ])
    );
    expect(groups).toEqual({
      'Waiting for verification': ['Waiting: Waiting for verification'],
      'In progress': ['Bounced: Proof rejected', 'Going: 40%'],
      Requested: ['Course paid: Asked 2026-12-02'],
      Finished: ['Done: 2026-12-01', 'Seeded: Starting progress'],
    });
  });
});
