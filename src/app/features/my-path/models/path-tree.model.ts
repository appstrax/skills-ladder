import { ProgressState } from '../../../core/models';

export interface TreeRungRow {
  type: 'rung';
  key: string;
  index: number;
  name: string;
  state: ProgressState;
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
  /** Tier level (1–5) of the hardest course, drives the accent colour. */
  tierLevel: number;
}

export interface TreeStageRow {
  type: 'stage';
  key: string;
  rungIndex: number;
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
  facts: DrawerFact[];
  listTitle: string;
  list: DrawerListItem[];
  people: string[];
  peopleTitle: string;
  action: DrawerAction;
}
