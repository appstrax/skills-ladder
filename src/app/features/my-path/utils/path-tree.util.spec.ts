import type { StageRequest } from '@shared/learner-api';

import { CareerPath, EnrolmentRequest } from '../../../core/models';
import { TreeContext } from '../models/path-tree.model';
import { courseDetail, stageDetail } from './path-tree.util';

describe('courseDetail action', () => {
  const course = (id: string) => ({
    id,
    title: id,
    weight: 2,
    categoryId: 'c',
    archived: false,
    price: 0,
  });
  const path = {
    id: 'p',
    name: 'Path',
    rungs: [{ name: 'One', tagline: '', courses: [course('a'), course('b'), course('c')] }],
    milestones: [],
    people: [[]],
  } as unknown as CareerPath;
  const record = (progress: number) => ({ title: '', xp: 200, progress, finishedOn: null });
  const ctx: TreeContext = {
    records: { b: record(40), c: record(100) },
    signedOff: [],
    mine: true,
  };

  const request = (courseId: string, status: 'pending' | 'denied', note = '') =>
    ({
      id: 1,
      courseId,
      reason: 'For the client work',
      start: 'Next week',
      requestedOn: '2026-12-08',
      status,
      decision: status === 'denied' ? { by: 'Ada', at: '2026-12-08', note } : null,
      history: [],
    }) as unknown as EnrolmentRequest;
  const paid = {
    ...path,
    rungs: [
      {
        ...path.rungs[0],
        courses: [{ ...course('a'), price: 900 }, ...path.rungs[0].courses.slice(1)],
      },
    ],
  } as CareerPath;

  // The drawer shows the same action as the course page.
  it('starts a free course, and asks to enrol on a paid one', () => {
    expect(courseDetail(path, ctx, 'a')?.action).toEqual({
      label: 'Start course',
      course: 'start',
      courseId: 'a',
    });
    const a = courseDetail(paid, ctx, 'a')!;
    expect(a.action).toEqual({ label: 'Request enrolment', course: 'request', courseId: 'a' });
    expect(a.enrolment).toEqual({ courseId: 'a', price: 900, deniedNote: undefined });
  });

  it('shows a pending request, and a denied one’s note with a fresh request', () => {
    const pending = courseDetail(paid, ctx, 'a', [request('a', 'pending')])!;
    expect(pending.action).toEqual({ label: 'Request pending', course: 'pending', courseId: 'a' });
    const denied = courseDetail(paid, ctx, 'a', [request('a', 'denied', 'Not this quarter')])!;
    expect(denied.action?.course).toBe('request');
    expect(denied.enrolment?.deniedNote).toBe('Not this quarter');
  });

  it('continues a started course on its course page', () => {
    expect(courseDetail(path, ctx, 'b')?.action).toEqual({
      label: 'Continue course',
      link: '/courses/b',
    });
  });

  it('asks for a review once the course is finished', () => {
    expect(courseDetail(path, ctx, 'c')?.action?.label).toBe('Review this course');
  });

  // The rung's other courses each show where the learner is with them.
  it('lists the rung’s other courses with their state and progress', () => {
    const list = courseDetail(path, ctx, 'a')!.list;
    expect(list.map((x) => [x.title, x.chipState, x.status])).toEqual([
      ['b', 'progress', 'In progress · 40%'],
      ['c', 'done', 'Completed'],
    ]);
    // An unstarted course is "Up next" only when it's the one to do next.
    const fresh: TreeContext = { ...ctx, records: { c: record(100) } };
    expect(courseDetail(path, fresh, 'c')!.list.map((x) => x.status)).toEqual([
      'Up next',
      'Not started',
    ]);
  });
});

describe('stageDetail action', () => {
  const course = (id: string) => ({
    id,
    title: id,
    weight: 2,
    categoryId: 'c',
    archived: false,
    price: 0,
  });
  const stage = { id: 'p.stage-0', title: 'Associate', afterRung: 0, xp: 300 };
  const path = {
    id: 'p',
    name: 'Path',
    rungs: [{ name: 'One', tagline: '', courses: [course('a')] }],
    milestones: [stage],
    people: [[]],
  } as unknown as CareerPath;
  const record = (progress: number) => ({ title: '', xp: 200, progress, finishedOn: null });
  const ready: TreeContext = { records: { a: record(100) }, signedOff: [], mine: true };
  const asked = (status: StageRequest['status'], note = ''): StageRequest => ({
    id: 1,
    pathId: 'p',
    stageId: stage.id,
    requestedAt: '2026-12-09T10:00:00.000Z',
    status,
    decision: status === 'pending' ? null : { by: 'Ada', at: '2026-12-09T11:00:00.000Z', note },
    history: [],
  });
  const signoff = (ctx: TreeContext) => stageDetail(path, ctx, stage.id)!.list.at(-1)!.end;

  it('only offers a request once every course up to the stage is finished', () => {
    const early = stageDetail(path, { ...ready, records: { a: record(40) } }, stage.id)!;
    expect(early.state).toBe('open');
    expect(early.action?.stage).toBeUndefined();
    expect(early.action?.label).toBe('View requirements');

    const detail = stageDetail(path, ready, stage.id)!;
    expect(detail.action).toEqual({
      label: 'Request sign-off',
      stage: 'request',
      stageId: stage.id,
    });
    expect(signoff(ready)).toBe('Pending');
  });

  it('shows a request that is waiting', () => {
    const ctx = { ...ready, stageRequests: [asked('pending')] };
    expect(stageDetail(path, ctx, stage.id)!.action).toEqual({
      label: 'Sign-off requested',
      stage: 'pending',
      stageId: stage.id,
    });
    expect(signoff(ctx)).toBe('Requested');
  });

  it('shows a declined request’s note and offers to ask again', () => {
    const ctx = { ...ready, stageRequests: [asked('declined', 'Pair on an on-call first')] };
    const detail = stageDetail(path, ctx, stage.id)!;
    expect(detail.declinedNote).toBe('Pair on an on-call first');
    expect(detail.action).toEqual({
      label: 'Request sign-off again',
      stage: 'request',
      stageId: stage.id,
    });
    expect(signoff(ctx)).toBe('Declined');
  });

  it('keeps showing a waiting request when the ladder changes under it', () => {
    const ctx = { ...ready, records: { a: record(40) }, stageRequests: [asked('pending')] };
    expect(stageDetail(path, ctx, stage.id)!.action?.label).toBe('Sign-off requested');
  });

  it('asks for an earlier stage first, until it is held or waiting', () => {
    const later = { id: 'p.stage-1', title: 'Engineer', afterRung: 1, xp: 600 };
    const ladder = {
      ...path,
      rungs: [...path.rungs, { name: 'Two', tagline: '', courses: [course('b')] }],
      milestones: [stage, later],
    } as unknown as CareerPath;
    const done = { ...ready, records: { a: record(100), b: record(100) } };
    expect(stageDetail(ladder, done, later.id)!.action).toEqual({
      label: 'Ask for Associate first',
      toast: 'Career stages are signed off in ladder order: ask for Associate first.',
    });
    const waiting = { ...done, stageRequests: [asked('pending')] };
    expect(stageDetail(ladder, waiting, later.id)!.action?.stage).toBe('request');
  });

  it('shows a held stage as reached', () => {
    const ctx = { ...ready, signedOff: [stage.id], stageRequests: [asked('approved')] };
    const detail = stageDetail(path, ctx, stage.id)!;
    expect(detail.state).toBe('done');
    expect(detail.action?.label).toBe('Stage reached');
    expect(detail.declinedNote).toBeUndefined();
    expect(signoff(ctx)).toBe('Signed off');
  });
});
