import { describe, expect, it } from 'vitest';

import type { CourseRecord, EnrolmentRequest, LearnerSnapshot } from '@shared/learner-api';

import { latestDecisionAt, newsSince } from './learner-news.util';

const decision = (at: string, note = '') => ({ by: 'Ada Admin', at, note });
const request = (courseId: string, status: EnrolmentRequest['status'], at: string, note = '') =>
  ({
    id: 1,
    courseId,
    reason: 'r',
    start: 's',
    requestedOn: '2026-12-01',
    status,
    decision: decision(at, note),
    history: [],
  }) as EnrolmentRequest;
const record = (status: 'verified' | 'rejected', at: string, note = ''): CourseRecord => ({
  title: 'Kubernetes core',
  xp: 600,
  progress: status === 'verified' ? 100 : 0,
  finishedOn: null,
  completion: {
    id: 1,
    status,
    submittedAt: '2026-12-01T00:00:00.000Z',
    proof: { kind: 'link', url: 'https://x.test' },
    review: decision(at, note),
    history: [],
  },
});
const snapshot = (over: Partial<LearnerSnapshot>): LearnerSnapshot => ({
  personality: null,
  characterId: null,
  pathId: null,
  pathChosen: false,
  onboarded: true,
  bonusXp: 0,
  dailyDoneOn: null,
  companyDone: [],
  onboarding: {},
  companyOnboarded: false,
  courseRecords: {},
  enrolmentRequests: [],
  signedOff: [],
  ...over,
});

const SINCE = '2026-12-04T10:00:00.000Z';
const LATER = '2026-12-04T11:00:00.000Z';
const EARLIER = '2026-12-04T09:00:00.000Z';

describe('newsSince', () => {
  it('reports nothing on the first sync', () => {
    const s = snapshot({ courseRecords: { c: record('verified', LATER) } });
    expect(newsSince(s, null, () => 'x')).toEqual({ notices: [], celebrate: [] });
  });

  it('tells the learner about decisions made since, and celebrates verified courses', () => {
    const s = snapshot({
      enrolmentRequests: [
        request('a', 'approved', LATER),
        request('b', 'denied', LATER, 'No budget'),
        request('old', 'denied', EARLIER),
      ],
      courseRecords: {
        v: record('verified', LATER),
        r: record('rejected', LATER, 'Wrong course'),
        seen: record('verified', EARLIER),
      },
    });
    const { notices, celebrate } = newsSince(s, SINCE, (id) => `Course ${id}`);
    expect(celebrate).toEqual(['v']);
    expect(notices.map((n) => n.title)).toEqual([
      'Enrolment approved',
      'Enrolment not approved',
      'Course verified',
      'Completion not verified',
    ]);
    expect(notices[1].detail).toBe('Course b: No budget');
    expect(notices[3].detail).toBe('Kubernetes core: Wrong course');
    expect(notices[0].link).toBe('/courses/a');
  });

  it('treats everything as news when no decision had been seen yet', () => {
    const s = snapshot({ enrolmentRequests: [request('a', 'approved', EARLIER)] });
    expect(newsSince(s, '', () => 'x').notices).toHaveLength(1);
  });
});

describe('latestDecisionAt', () => {
  it('finds the newest decision, including earlier ones in history', () => {
    const withHistory = request('a', 'pending', EARLIER);
    withHistory.decision = null;
    withHistory.history = [{ ...decision(LATER), outcome: 'denied' }];
    const s = snapshot({
      enrolmentRequests: [withHistory],
      courseRecords: { v: record('verified', SINCE) },
    });
    expect(latestDecisionAt(s)).toBe(LATER);
    expect(latestDecisionAt(snapshot({}))).toBe('');
  });
});
