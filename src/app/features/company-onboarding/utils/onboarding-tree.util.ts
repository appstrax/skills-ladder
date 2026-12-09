import type { StepProofKind } from '@shared/catalogue';
import type { OnboardingClaim } from '@shared/learner-api';

import { ONBOARDING_PATH_ID } from '../../../core/data/company-courses.data';
import { CareerPath, CompanyCourse } from '../../../core/models';
import { CourseRecords } from '../../../core/utils/path-progress.util';
import { CardNote } from '../../my-path/components/path-tree-view/path-tree-view';
import { DrawerDetail, TreeContext } from '../../my-path/models/path-tree.model';

// Company onboarding drawn like a career path, so it looks and works the same: one rung,
// FDE Foundation, with the onboarding courses on it.

const POINTS_PER_XP = 100;

/** Where a learner is with an onboarding course. */
export type OnboardingStatus = 'todo' | 'waiting' | 'sent-back' | 'verified';

/** What the learner sends for each kind of step, in a few words. */
export const PROOF_LABEL: Record<StepProofKind, string> = {
  confirm: 'Confirm',
  screenshot: 'Screenshot',
  link: 'Link',
};

export function onboardingStatus(
  courseId: string,
  companyDone: readonly string[],
  proof: Readonly<Record<string, OnboardingClaim>>
): OnboardingStatus {
  if (companyDone.includes(courseId)) return 'verified';
  const claim = proof[courseId];
  if (claim?.status === 'pending') return 'waiting';
  if (claim?.status === 'rejected') return 'sent-back';
  return 'todo';
}

/** The onboarding courses as a one-rung ladder for the path tree. */
export const onboardingPath = (courses: readonly CompanyCourse[]): CareerPath => ({
  id: ONBOARDING_PATH_ID,
  name: 'FDE Foundation',
  short: 'FDE',
  icon: 'people',
  blurb: 'Where everyone starts.',
  roles: [],
  categoryIds: [],
  milestones: [],
  people: [[]],
  rungs: [
    {
      name: 'FDE Foundation',
      tagline: 'Where everyone starts',
      courses: courses.map((c) => ({
        id: c.id,
        title: c.title,
        categoryId: '',
        // Points set the card's XP and difficulty colour; every onboarding course is worth the same.
        weight: c.xp / POINTS_PER_XP,
        provider: 'Appstrax (internal)',
        link: '',
        description: c.summary,
        price: 0,
        hours: `${c.minutes} min`,
        lessons: c.steps.length,
        certificate: false,
        archived: false,
      })),
    },
  ],
});

/**
 * The learner's onboarding, in the shape the path tree reads: verified courses are done, and
 * ones with proof sent (waiting, or sent back) are in progress.
 */
export function onboardingContext(
  courses: readonly CompanyCourse[],
  companyDone: readonly string[],
  proof: Readonly<Record<string, OnboardingClaim>>
): TreeContext {
  const records: CourseRecords = Object.fromEntries(
    courses.flatMap((c) => {
      const status = onboardingStatus(c.id, companyDone, proof);
      if (status === 'todo') return [];
      const progress = status === 'verified' ? 100 : 50;
      return [[c.id, { title: c.title, xp: c.xp, progress, finishedOn: null }]];
    })
  );
  return { records, signedOff: [], mine: true };
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** Each card's caption (steps and minutes) and review status, in place of a tier. */
export function onboardingNotes(
  courses: readonly CompanyCourse[],
  companyDone: readonly string[],
  proof: Readonly<Record<string, OnboardingClaim>>
): Record<string, CardNote> {
  return Object.fromEntries(
    courses.map((c): [string, CardNote] => {
      const status = onboardingStatus(c.id, companyDone, proof);
      const meta = `${plural(c.steps.length, 'step')} · ${c.minutes} min`;
      if (status === 'waiting')
        return [c.id, { meta, tag: { label: 'Waiting for review', tone: 'wait' } }];
      if (status === 'sent-back')
        return [c.id, { meta, tag: { label: 'Sent back', tone: 'back' } }];
      return [c.id, { meta }];
    })
  );
}

const ACTION_LABEL: Record<OnboardingStatus, string> = {
  todo: 'Start course',
  waiting: 'See what you sent',
  'sent-back': 'Fix and send again',
  verified: 'See what you sent',
};

/** One onboarding course for the side panel: its steps, and the way into the course. */
export function onboardingDetail(
  courses: readonly CompanyCourse[],
  courseId: string,
  companyDone: readonly string[],
  proof: Readonly<Record<string, OnboardingClaim>>
): DrawerDetail | null {
  const course = courses.find((c) => c.id === courseId);
  if (!course) return null;
  const status = onboardingStatus(course.id, companyDone, proof);
  return {
    kind: 'course',
    kicker: 'FDE Foundation · Company onboarding',
    title: course.title,
    state: status === 'verified' ? 'done' : status === 'todo' ? 'open' : 'progress',
    tierLevel: 1,
    // The admin's note is on the course page, where the proof is fixed.
    note:
      status === 'waiting'
        ? 'Waiting for review'
        : status === 'sent-back'
          ? 'Sent back'
          : undefined,
    facts: [
      { label: 'XP', value: `+${course.xp}` },
      { label: 'Minutes', value: String(course.minutes) },
      { label: 'Steps', value: String(course.steps.length) },
    ],
    listTitle: 'Steps',
    list: course.steps.map((step, i) => ({
      chip: status === 'verified' ? '✓' : String(i + 1),
      chipState: status === 'verified' ? 'done' : 'open',
      title: step.title,
      status: PROOF_LABEL[step.proof],
      end: '',
    })),
    people: [],
    peopleTitle: '',
    // A course finished before proof was asked for has nothing to show once it's verified.
    action:
      status === 'verified' && !proof[course.id]
        ? null
        : { label: ACTION_LABEL[status], link: `/company-onboarding/${course.id}` },
  };
}
