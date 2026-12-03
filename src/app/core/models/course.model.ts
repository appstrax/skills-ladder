import { ProgressState } from './tier.model';

/** A catalogue course with the learner's progress, and where it sits on a path if it does. */
export interface Course {
  id: string;
  /** Null for a catalogue course that isn't on the path being looked at. */
  pathId: string | null;
  pathName: string | null;
  rungIndex: number | null;
  rungName: string | null;
  categoryId: string;
  category: string;
  title: string;
  weight: number;
  xp: number;
  hours: string;
  lessons: number;
  status: ProgressState;
  /** 0–100 */
  progress: number;
}

/**
 * A learner's record of one course. Kept even when the course is later moved or removed
 * from the ladder, so finished work and its XP are never lost.
 */
export interface CourseRecord {
  title: string;
  xp: number;
  /** 0–100; 100 means finished. */
  progress: number;
  /** YYYY-MM-DD; null until finished, or when the date isn't known (seeded progress). */
  finishedOn: string | null;
}

/** A learner's request to enrol on a course, waiting for manager approval. */
export interface EnrolmentRequest {
  courseId: string;
  reason: string;
  /** Preferred start, as chosen in the request form. */
  start: string;
  /** YYYY-MM-DD */
  requestedOn: string;
}
