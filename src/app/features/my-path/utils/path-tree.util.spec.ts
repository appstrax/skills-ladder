import { CareerPath, EnrolmentRequest } from '../../../core/models';
import { TreeContext } from '../models/path-tree.model';
import { courseDetail } from './path-tree.util';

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
    });
    const a = courseDetail(paid, ctx, 'a')!;
    expect(a.action).toEqual({ label: 'Request enrolment', course: 'request' });
    expect(a.enrolment).toEqual({ courseId: 'a', price: 900, deniedNote: undefined });
  });

  it('shows a pending request, and a denied one’s note with a fresh request', () => {
    const pending = courseDetail(paid, { ...ctx, requests: [request('a', 'pending')] }, 'a')!;
    expect(pending.action).toEqual({ label: 'Request pending', course: 'pending' });
    const denied = courseDetail(
      paid,
      { ...ctx, requests: [request('a', 'denied', 'Not this quarter')] },
      'a'
    )!;
    expect(denied.action.course).toBe('request');
    expect(denied.enrolment?.deniedNote).toBe('Not this quarter');
  });

  it('continues a started course on its course page', () => {
    expect(courseDetail(path, ctx, 'b')?.action).toEqual({
      label: 'Continue course',
      link: '/courses/b',
    });
  });

  it('asks for a review once the course is finished', () => {
    expect(courseDetail(path, ctx, 'c')?.action.label).toBe('Review this course');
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
