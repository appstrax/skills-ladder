import { CareerPath } from '../../../core/models';
import { COMPANY_COURSES, ONBOARDING_PATH_ID } from '../../../core/data/company-courses.data';
import { CourseRecords } from '../../../core/utils/path-progress.util';
import { DrawerDetail, TreeContext } from '../../my-path/models/path-tree.model';

// Company onboarding drawn like a career path, so it looks and works the same: one rung,
// FDE Foundation, with the onboarding courses on it.

const POINTS_PER_XP = 100;

/** The onboarding courses as a one-rung ladder for the path tree. */
export const ONBOARDING_PATH: CareerPath = {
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
      courses: COMPANY_COURSES.map((c) => ({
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
        lessons: c.lessons.length,
        certificate: false,
        archived: false,
      })),
    },
  ],
};

/** The learner's onboarding progress, in the shape the path tree reads. */
export function onboardingContext(companyDone: readonly string[]): TreeContext {
  const records: CourseRecords = Object.fromEntries(
    COMPANY_COURSES.filter((c) => companyDone.includes(c.id)).map((c) => [
      c.id,
      { title: c.title, xp: c.xp, progress: 100, finishedOn: null },
    ])
  );
  return { records, signedOff: [], mine: true };
}

/** One onboarding course for the side panel: its lessons, and the way into the course. */
export function onboardingDetail(
  courseId: string,
  companyDone: readonly string[]
): DrawerDetail | null {
  const course = COMPANY_COURSES.find((c) => c.id === courseId);
  if (!course) return null;
  const done = companyDone.includes(course.id);
  return {
    kind: 'course',
    kicker: 'FDE Foundation · Company onboarding',
    title: course.title,
    state: done ? 'done' : 'open',
    tierLevel: 1,
    facts: [
      { label: 'XP', value: `+${course.xp}` },
      { label: 'Minutes', value: String(course.minutes) },
      { label: 'Lessons', value: String(course.lessons.length) },
    ],
    listTitle: 'Lessons',
    list: course.lessons.map((title, i) => ({
      chip: done ? '✓' : String(i + 1),
      chipState: done ? 'done' : 'open',
      title,
      end: '',
    })),
    people: [],
    peopleTitle: '',
    action: {
      label: done ? 'Read it again' : 'Start course',
      link: `/company-onboarding/${course.id}`,
    },
  };
}
