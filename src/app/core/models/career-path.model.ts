export type PathIcon = 'people' | 'servers' | 'cloud' | 'shield' | 'blocks';

export interface PathCourse {
  title: string;
  weight: number;
}

export interface PathModule {
  title: string;
  description: string;
  courses: PathCourse[];
}

export interface Rung {
  name: string;
  tagline: string;
  modules: PathModule[];
}

export interface CareerPath {
  id: string;
  name: string;
  short: string;
  icon: PathIcon;
  blurb: string;
  roles: string[];
  /** Career stage titles reached after rungs 2, 4 and 6. */
  stages: [string, string, string];
  rungs: Rung[];
  /** Initials of colleagues currently on each rung (placeholder). */
  people: string[][];
}
