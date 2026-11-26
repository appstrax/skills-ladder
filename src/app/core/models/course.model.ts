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
