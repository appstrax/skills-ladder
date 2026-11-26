export interface Tier {
  /** 1–5, matches the `.tier-N` style class. */
  level: number;
  name: string;
  range: string;
}

export type ProgressState = 'done' | 'progress' | 'open' | 'locked';
