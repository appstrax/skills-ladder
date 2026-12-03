import { ProgressState } from '../../../core/models';
import { CourseRecords } from '../../../core/utils/path-progress.util';

/** Whose progress the tree shows. */
export interface TreeContext {
  records: CourseRecords;
  signedOff: readonly string[];
  /** The learner's own path: marks where they are and what to do next. */
  mine: boolean;
}

export interface TreeRungRow {
  type: 'rung';
  key: string;
  index: number;
  name: string;
  state: ProgressState;
  /** The rung the learner is working on. */
  here: boolean;
}

export interface TreeModuleRow {
  type: 'module';
  key: string;
  rungIndex: number;
  moduleIndex: number;
  side: 'left' | 'right';
  title: string;
  meta: string;
  xp: number;
  state: ProgressState;
  rungState: ProgressState;
  /** On a rung above the learner's: they can start it, they're just skipping ahead. */
  ahead: boolean;
  /** Holds the recommended next course. */
  next: boolean;
  /** Tier level (1–5) of the hardest course, drives the accent colour. */
  tierLevel: number;
}

export interface TreeStageRow {
  type: 'stage';
  key: string;
  milestoneId: string;
  title: string;
  xp: number;
  state: ProgressState;
}

export type TreeRow = TreeRungRow | TreeModuleRow | TreeStageRow;

export interface DrawerListItem {
  chip: string;
  chipState?: ProgressState;
  /** Tier level for course weight chips. */
  tierLevel?: number;
  title: string;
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
}

export interface DrawerDetail {
  kind: 'module' | 'stage';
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
  action: DrawerAction;
}
