import { ProgressState } from './tier.model';

export interface Course {
  id: string;
  pathId: string;
  pathName: string;
  rungIndex: number;
  rungName: string;
  moduleIndex: number;
  module: string;
  title: string;
  weight: number;
  xp: number;
  hours: string;
  lessons: number;
  status: ProgressState;
  /** 0–100 */
  progress: number;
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
