export interface ChallengeFix {
  label: string;
  correct: boolean;
  /** Shown after picking: why this fix works, or why it doesn't. */
  explain: string;
}

/** One broken pipeline stage the learner has to repair. */
export interface ChallengeFault {
  stage: string;
  /** Terminal output shown for the failing stage. */
  log: string[];
  question: string;
  fixes: ChallengeFix[];
}

export interface WeeklyChallengeDef {
  title: string;
  minutes: number;
  xp: number;
  lives: number;
  /** Pipeline stages in run order. */
  stages: string[];
  faults: ChallengeFault[];
}

export type StageState = 'idle' | 'running' | 'passed' | 'failed' | 'blocked';
