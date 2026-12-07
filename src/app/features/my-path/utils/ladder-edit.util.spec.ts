import { describe, expect, it } from 'vitest';

import { CareerPath } from '../../../core/models';
import {
  addRung,
  ladderErrors,
  removeRung,
  removeRungBlocker,
  updateRung,
} from './ladder-edit.util';

const course = (id: string) =>
  ({ id, title: id }) as CareerPath['rungs'][number]['courses'][number];

const PATH = {
  id: 'p',
  name: 'Platform',
  rungs: [
    { name: 'Foundations', tagline: 'Start', courses: [course('a')] },
    { name: 'Empty', tagline: '', courses: [] },
    { name: 'Scale', tagline: '', courses: [course('b')] },
    { name: 'Also empty', tagline: '', courses: [] },
  ],
  milestones: [
    { id: 'p.stage-0', title: 'Engineer', afterRung: 0, xp: 250 },
    { id: 'p.stage-1', title: 'Lead', afterRung: 2, xp: 500 },
    { id: 'p.stage-2', title: 'Principal', afterRung: 1, xp: 900 },
  ],
  people: [['AB'], [], ['CD'], []],
  categoryIds: [],
} as unknown as CareerPath;

describe('rung editing', () => {
  it('adds a named rung at the end, with room for its colleagues', () => {
    const next = addRung(PATH, '  Mentoring ', ' Teach others ');
    expect(next.rungs.at(-1)).toEqual({ name: 'Mentoring', tagline: 'Teach others', courses: [] });
    expect(next.people).toHaveLength(5);
    expect(PATH.rungs).toHaveLength(4);
  });

  it('renames a rung', () => {
    const next = updateRung(PATH, 0, { name: 'Basics', tagline: 'First steps' });
    expect(next.rungs[0]).toMatchObject({ name: 'Basics', tagline: 'First steps' });
  });

  it('says why a rung can’t be removed: courses, a career stage after it, or it is the last', () => {
    expect(removeRungBlocker(PATH, 0)).toMatch(/1 course/);
    expect(removeRungBlocker(PATH, 1)).toMatch(/Principal/);
    expect(removeRungBlocker(PATH, 3)).toBeNull();
    const one = { ...PATH, rungs: [PATH.rungs[1]], milestones: [] } as CareerPath;
    expect(removeRungBlocker(one, 0)).toMatch(/at least one rung/);
  });

  it('removes an empty rung, keeping later stages on the same rungs', () => {
    const withoutStage = { ...PATH, milestones: PATH.milestones.slice(0, 2) } as CareerPath;
    const next = removeRung(withoutStage, 1);
    expect(next.rungs.map((r) => r.name)).toEqual(['Foundations', 'Scale', 'Also empty']);
    expect(next.milestones.map((m) => [m.title, next.rungs[m.afterRung].name])).toEqual([
      ['Engineer', 'Foundations'],
      ['Lead', 'Scale'],
    ]);
    expect(next.people).toEqual([['AB'], ['CD'], []]);
  });

  it('leaves the ladder alone when the rung can’t be removed', () => {
    expect(removeRung(PATH, 0)).toBe(PATH);
  });

  it('lets a ladder be saved with an empty rung, but not a nameless one', () => {
    expect(ladderErrors(PATH)).toEqual([]);
    expect(ladderErrors(updateRung(PATH, 1, { name: ' ' }))).toEqual(['Rung 2 needs a name.']);
  });
});
