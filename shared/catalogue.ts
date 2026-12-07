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

/** Everything the catalogue holds, as the API serves it to signed-in people. */
export interface Catalogue {
  categories: CourseCategory[];
  courses: CatalogueCourse[];
  paths: StoredLadder[];
}

export const MIN_WEIGHT = 1;
export const MAX_WEIGHT = 10;
/** A ladder has at least one rung, and no more than this. */
export const MAX_RUNGS = 12;

/** XP a course is worth: 100 per point. */
export const courseXp = (weight: number): number => weight * 100;
