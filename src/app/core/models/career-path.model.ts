import { CatalogueCourse } from './catalogue.model';

export type PathIcon = 'people' | 'servers' | 'cloud' | 'shield' | 'blocks';

/** A course as it sits on a path: the catalogue course itself. */
export type PathCourse = CatalogueCourse;

export interface Rung {
  name: string;
  tagline: string;
  /** Resolved from the catalogue; stored ladders keep only the ids. */
  courses: PathCourse[];
}

/** Career stage reached after a rung, once every course up to it is done and signed off. */
export interface Milestone {
  id: string;
  title: string;
  /** Index of the rung the milestone follows. */
  afterRung: number;
  xp: number;
}

export interface CareerPath {
  id: string;
  name: string;
  short: string;
  icon: PathIcon;
  blurb: string;
  roles: string[];
  /** Categories this path draws on; the path editor's picker shows them first. */
  categoryIds: string[];
  milestones: Milestone[];
  rungs: Rung[];
  /** Initials of colleagues currently on each rung (placeholder). */
  people: string[][];
}

/** A ladder as stored: rungs list catalogue course ids rather than courses. */
export interface StoredLadder extends Omit<CareerPath, 'rungs'> {
  rungs: { name: string; tagline: string; courseIds: string[] }[];
}
