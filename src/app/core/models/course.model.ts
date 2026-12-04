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

// Learner progress shapes are shared with the API, which stores them.
export type {
  AdminDecision,
  CompletionClaim,
  CompletionProof,
  CompletionStatus,
  CourseRecord,
  EnrolmentRequest,
  PastDecision,
  RequestStatus,
} from '@shared/learner-api';
