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
