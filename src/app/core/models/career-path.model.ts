export type PathIcon = 'people' | 'servers' | 'cloud' | 'shield' | 'blocks';

export interface PathCourse {
  /** Stable id: progress is recorded against it, so it survives moves and swaps. */
  id: string;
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

/** Career stage reached after a rung, once every module up to it is done and signed off. */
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
  milestones: Milestone[];
  rungs: Rung[];
  /** Initials of colleagues currently on each rung (placeholder). */
  people: string[][];
}
