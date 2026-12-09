// The course catalogue and career path ladders, as the API stores and serves them. Shared so the
// server and the browser agree on them.

/** A course category, such as Containers or Security. Every course has exactly one. */
export interface CourseCategory {
  id: string;
  name: string;
}

/** A course in the company catalogue. Paths reference it by id, so it exists once. */
export interface CatalogueCourse {
  /** Stable id: progress is recorded against it, so it survives moves and swaps. */
  id: string;
  title: string;
  categoryId: string;
  /** Points, 1–10: sets the XP and difficulty tier. */
  weight: number;
  provider: string;
  /** The real course (Udemy, Coursera …); empty when there isn't one. */
  link: string;
  description: string;
  /** Rand; 0 means free. */
  price: number;
  /** Duration, e.g. "3h 30m". */
  hours: string;
  lessons: number;
  certificate: boolean;
  /** Hidden from the catalogue and the path picker, but kept on paths that use it. */
  archived: boolean;
}

/** A new or edited course: the API manages the id and the archived flag. */
export type CourseInput = Omit<CatalogueCourse, 'id' | 'archived'>;

export type PathIcon = 'people' | 'servers' | 'cloud' | 'shield' | 'blocks';

/** Career stage reached after a rung, once every course up to it is done and signed off. */
export interface Milestone {
  id: string;
  title: string;
  /** Index of the rung the milestone follows. */
  afterRung: number;
  xp: number;
}

/** A rung as stored: its courses by catalogue id, in ladder order. */
export interface StoredRung {
  name: string;
  tagline: string;
  courseIds: string[];
}

/** A career path's ladder as stored. */
export interface StoredLadder {
  id: string;
  name: string;
  short: string;
  icon: PathIcon;
  blurb: string;
  roles: string[];
  /** Categories this path draws on; the course pickers show them first. */
  categoryIds: string[];
  milestones: Milestone[];
  rungs: StoredRung[];
  /** Initials of colleagues currently on each rung (placeholder). */
  people: string[][];
  /**
   * Bumped by every save. A save must send the version it was made from; an older one is
   * refused. Absent on the built-in defaults, which have never been saved.
   */
  version?: number;
}

/** Icons an admin can give an onboarding course. */
export const ONBOARDING_ICONS = [
  'clock',
  'servers',
  'calendar',
  'shield',
  'book',
  'people',
  'cloud',
  'blocks',
  'target',
  'message',
  'coins',
  'star',
] as const;
export type OnboardingIcon = (typeof ONBOARDING_ICONS)[number];

/** What a step asks the learner to send: a tick, a screenshot, or a link. */
export const STEP_PROOF_KINDS = ['confirm', 'screenshot', 'link'] as const;
export type StepProofKind = (typeof STEP_PROOF_KINDS)[number];

/** One thing to do in an onboarding course, and the proof that shows it was done. */
export interface OnboardingStep {
  /** Stable within its course: proof is sent against it. */
  id: string;
  title: string;
  /** How to do it; may be empty. */
  instructions: string;
  /** What good proof shows. The learner reads it before sending; the admin reviews against it. */
  expected: string;
  proof: StepProofKind;
}

/**
 * A company onboarding course (FDE Foundation): everyone does them before choosing a path. Each
 * is worth COMPANY_COURSE_XP, paid when an admin verifies the proof.
 */
export interface OnboardingCourse {
  /** Stable id: submissions are recorded against it. */
  id: string;
  title: string;
  icon: OnboardingIcon;
  summary: string;
  minutes: number;
  steps: OnboardingStep[];
  /** Hidden from onboarding; learners keep what they earned from it. */
  archived: boolean;
}

/** A step as an admin sends it: a new step has no id until the API gives it one. */
export type OnboardingStepInput = Omit<OnboardingStep, 'id'> & { id?: string };

/** A new or edited onboarding course: the API manages the ids and the archived flag. */
export interface OnboardingCourseInput {
  title: string;
  icon: OnboardingIcon;
  summary: string;
  minutes: number;
  steps: OnboardingStepInput[];
}

/** Steps per course; also bounds how many screenshots one submission can carry. */
export const MAX_ONBOARDING_STEPS = 8;
export const MAX_ONBOARDING_MINUTES = 600;

/** Everything the catalogue holds, as the API serves it to signed-in people. */
export interface Catalogue {
  categories: CourseCategory[];
  courses: CatalogueCourse[];
  paths: StoredLadder[];
  /** Company onboarding courses in order, archived ones included. */
  onboarding: OnboardingCourse[];
}

export const MIN_WEIGHT = 1;
export const MAX_WEIGHT = 10;
/** A ladder has at least one rung, and no more than this. */
export const MAX_RUNGS = 12;

/** XP a course is worth: 100 per point. */
export const courseXp = (weight: number): number => weight * 100;
