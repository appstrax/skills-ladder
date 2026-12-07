import type { CatalogueCourse, Milestone, PathIcon } from '@shared/catalogue';

export type { Milestone, PathIcon, StoredLadder } from '@shared/catalogue';

/** A course as it sits on a path: the catalogue course itself. */
export type PathCourse = CatalogueCourse;

export interface Rung {
  name: string;
  tagline: string;
  /** Resolved from the catalogue; stored ladders keep only the ids. */
  courses: PathCourse[];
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
  /** The saved version this copy came from; sent back with a save (see StoredLadder). */
  version?: number;
}
