import type { StageRequest } from '@shared/learner-api';

import { ProgressState } from '../../../core/models';
import { CourseAction } from '../../../core/utils/course-action.util';
import { CourseRecords } from '../../../core/utils/path-progress.util';

/** Whose progress the tree shows. */
export interface TreeContext {
  records: CourseRecords;
  signedOff: readonly string[];
  /** The latest sign-off request per stage; none when omitted. */
  stageRequests?: readonly StageRequest[];
  /** The learner's own path: marks where they are and what to do next. */
  mine: boolean;
}

/** One course as a branch off the trunk. */
export interface TreeCourseNode {
  id: string;
  title: string;
  meta: string;
  xp: number;
  state: ProgressState;
  /** Tier level (1–5), drives the accent colour. */
  tierLevel: number;
  side: 'left' | 'right';
  /** On a rung above the learner's: they can start it, they're just skipping ahead. */
  ahead: boolean;
  /** The recommended next course. */
  next: boolean;
  /** Retired from the catalogue: admins see it to remove it, learners only if they finished it. */
  archived: boolean;
}

/** A career stage reached after a rung. */
export interface TreeStageNode {
  id: string;
  title: string;
  xp: number;
  state: ProgressState;
}

/** A rung with its courses and the career stages that follow it. */
export interface TreeRung {
  index: number;
  name: string;
  state: ProgressState;
  /** The rung the learner is working on. */
  here: boolean;
  courses: TreeCourseNode[];
  stages: TreeStageNode[];
}

export interface DrawerListItem {
  chip: string;
  chipState?: ProgressState;
  /** Tier level for course weight chips. */
  tierLevel?: number;
  title: string;
  /** Where the learner is with it, under the title, e.g. "In progress · 40%". */
  status?: string;
  end: string;
  endDone?: boolean;
  /** Opens the course. */
  link?: string;
}

export interface DrawerFact {
  label: string;
  value: string;
}

export interface DrawerAction {
  label: string;
  link?: string;
  fragment?: string;
  toast?: string;
  /** A course action the drawer carries out itself, e.g. starting or requesting the course. */
  course?: CourseAction;
  /** The course the action is for. */
  courseId?: string;
  /** A stage's sign-off: ask for it, or it's waiting for an admin. */
  stage?: 'request' | 'pending';
  /** The stage the action is for. */
  stageId?: string;
}

/** A paid course's enrolment, for requesting it from the drawer. */
export interface DrawerEnrolment {
  courseId: string;
  price: number;
  /** The admin's note on a denied request, shown until the learner asks again. */
  deniedNote?: string;
}

export interface DrawerDetail {
  kind: 'course' | 'stage';
  kicker: string;
  title: string;
  state: ProgressState;
  tierLevel?: number;
  /** Extra label beside the state, e.g. "Ahead of your rung". */
  note?: string;
  facts: DrawerFact[];
  listTitle: string;
  list: DrawerListItem[];
  people: string[];
  peopleTitle: string;
  /** The panel's button; null when there's nothing to do (e.g. onboarding finished long ago). */
  action: DrawerAction | null;
  enrolment?: DrawerEnrolment;
  /** The admin's note on a declined sign-off, shown until the learner asks again. */
  declinedNote?: string;
}
