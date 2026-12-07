import { CareerPath } from '../../../core/models';
import { TreeContext } from '../models/path-tree.model';
import { courseDetail } from './path-tree.util';

describe('courseDetail action', () => {
  const course = (id: string) => ({ id, title: id, weight: 2, categoryId: 'c', archived: false });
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

  it('opens the course page for a course not yet finished, whatever its state', () => {
    // The course page decides between start, continue and request enrolment.
    expect(courseDetail(path, ctx, 'a')?.action).toEqual({
      label: 'Open course',
      link: '/courses/a',
    });
    expect(courseDetail(path, ctx, 'b')?.action).toEqual({
      label: 'Open course',
      link: '/courses/b',
    });
  });

  it('asks for a review once the course is finished', () => {
    expect(courseDetail(path, ctx, 'c')?.action.label).toBe('Write a review');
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
