import { COMPANY_COURSES } from '../../../core/data/company-courses.data';
import { buildTree } from '../../my-path/utils/path-tree.util';
import { ONBOARDING_PATH, onboardingContext, onboardingDetail } from './onboarding-tree.util';

describe('onboarding tree', () => {
  const [first, second] = COMPANY_COURSES;

  it('draws the onboarding courses as one FDE Foundation rung', () => {
    const [rung] = buildTree(ONBOARDING_PATH, onboardingContext([]));
    expect(rung.name).toBe('FDE Foundation');
    expect(rung.courses.map((c) => c.title)).toEqual(COMPANY_COURSES.map((c) => c.title));
    expect(rung.courses.map((c) => c.xp)).toEqual(COMPANY_COURSES.map((c) => c.xp));
  });

  it('marks finished courses done and the next one up next', () => {
    const [rung] = buildTree(ONBOARDING_PATH, onboardingContext([first.id]));
    expect(rung.courses[0].state).toBe('done');
    expect(rung.courses[1]).toEqual(expect.objectContaining({ state: 'open', next: true }));
    expect(rung.state).toBe('progress');
  });

  it('describes a course for the side panel, with its lessons and a way into it', () => {
    const open = onboardingDetail(second.id, [])!;
    expect(open.title).toBe(second.title);
    expect(open.state).toBe('open');
    expect(open.facts).toEqual([
      { label: 'XP', value: `+${second.xp}` },
      { label: 'Minutes', value: String(second.minutes) },
      { label: 'Lessons', value: String(second.lessons.length) },
    ]);
    expect(open.list.map((l) => l.title)).toEqual(second.lessons);
    expect(open.action).toEqual({
      label: 'Start course',
      link: `/company-onboarding/${second.id}`,
    });

    // Finished: the lessons are ticked and the course can be read again.
    const done = onboardingDetail(second.id, [second.id])!;
    expect(done.state).toBe('done');
    expect(done.list.every((l) => l.chipState === 'done')).toBe(true);
    expect(done.action.label).toBe('Read it again');

    expect(onboardingDetail('nope', [])).toBeNull();
  });
});
