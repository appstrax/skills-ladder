export type RankId = 'master' | 'expert' | 'specialist' | 'practitioner' | 'apprentice';

export interface Rank {
  id: RankId;
  name: string;
  short: string;
  rule: string;
}

export interface LeaderboardEntry {
  initials: string;
  name: string;
  pathName: string;
  coursesDone: number;
  coursesTotal: number;
  modules: number;
  score: number;
  rank: RankId;
  /** Absolute board position (placeholder for the signed-in user's real position). */
  position?: number;
  isMe?: boolean;
}
