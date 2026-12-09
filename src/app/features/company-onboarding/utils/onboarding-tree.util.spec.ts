import type { OnboardingClaim } from '@shared/learner-api';
import { COMPANY_COURSE_XP } from '@shared/learner-api';

import { SEED_ONBOARDING } from '../../../core/data/career-paths.data';
import { CompanyCourse } from '../../../core/models';
import { buildTree } from '../../my-path/utils/path-tree.util';
import {
  onboardingContext,
  onboardingDetail,
  onboardingNotes,
  onboardingPath,
} from './onboarding-tree.util';

describe('onboarding tree', () => {
  const COURSES: CompanyCourse[] = SEED_ONBOARDING.map(({ archived: _a, ...c }) => ({
    ...c,
    xp: COMPANY_COURSE_XP,
  }));
  const PATH = onboardingPath(COURSES);
  const [first, second, cadence] = COURSES;
  const claim = (status: OnboardingClaim['status'], note = ''): OnboardingClaim => ({
    id: 1,
    status,
    submittedAt: '2026-12-08T10:00:00.000Z',
    steps: [],
    review: status === 'pending' ? null : { by: 'Ada', at: '2026-12-08T11:00:00.000Z', note },
    history: [],
  });

  it('draws the onboarding courses as one FDE Foundation rung', () => {
    const [rung] = buildTree(PATH, onboardingContext(COURSES, [], {}));
    expect(rung.name).toBe('FDE Foundation');
    expect(rung.courses.map((c) => c.title)).toEqual(COURSES.map((c) => c.title));
    expect(rung.courses.map((c) => c.xp)).toEqual(COURSES.map((c) => c.xp));
  });

  it('shows verified courses done, and ones with proof sent in progress', () => {
    const proof = { [second.id]: claim('pending'), [cadence.id]: claim('rejected', 'Blurry.') };
    const [rung] = buildTree(PATH, onboardingContext(COURSES, [first.id], proof));
    expect(rung.courses.slice(0, 4).map((c) => c.state)).toEqual([
      'done',
      'progress',
      'progress',
      'open',
    ]);
  });

  it('captions each card with its steps and minutes, and its review status', () => {
    const notes = onboardingNotes(COURSES, [first.id], {
      [second.id]: claim('pending'),
      [cadence.id]: claim('rejected', 'Blurry.'),
    });
    expect(notes[first.id]).toEqual({ meta: '1 step · 20 min' });
    expect(notes[second.id].tag).toEqual({ label: 'Waiting for review', tone: 'wait' });
    expect(notes[cadence.id]).toEqual({
      meta: '3 steps · 30 min',
      tag: { label: 'Sent back', tone: 'back' },
    });
  });

  it('describes a course for the side panel: its steps, proof and the way in', () => {
    const open = onboardingDetail(COURSES, cadence.id, [], {})!;
    expect(open.title).toBe(cadence.title);
    expect(open.state).toBe('open');
    expect(open.facts).toEqual([
      { label: 'XP', value: `+${cadence.xp}` },
      { label: 'Minutes', value: String(cadence.minutes) },
      { label: 'Steps', value: '3' },
    ]);
    expect(open.list.map((l) => [l.title, l.status])).toEqual([
      ['Install the Cadence skill', 'Screenshot'],
      ['Add a ticket', 'Link'],
      ['Implement a ticket', 'Screenshot'],
    ]);
    expect(open.action).toEqual({
      label: 'Start course',
      link: `/company-onboarding/${cadence.id}`,
    });

    const back = onboardingDetail(COURSES, cadence.id, [], { [cadence.id]: claim('rejected') })!;
    expect(back.note).toBe('Sent back');
    expect(back.action?.label).toBe('Fix and send again');

    const verified = onboardingDetail(COURSES, cadence.id, [cadence.id], {
      [cadence.id]: claim('verified'),
    })!;
    expect(verified.state).toBe('done');
    expect(verified.list.every((l) => l.chipState === 'done')).toBe(true);
    expect(verified.action?.label).toBe('See what you sent');

    // Finished before onboarding asked for proof: nothing was sent, so there's nothing to open.
    expect(onboardingDetail(COURSES, cadence.id, [cadence.id], {})!.action).toBeNull();

    expect(onboardingDetail(COURSES, 'nope', [], {})).toBeNull();
  });
});
