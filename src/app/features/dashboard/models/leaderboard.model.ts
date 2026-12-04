import { RankId } from '../../../core/utils/rank.util';

export interface LeaderboardEntry {
  initials: string;
  name: string;
  pathName: string;
  score: number;
  rank: RankId;
  isMe?: boolean;
}
