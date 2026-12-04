export interface SessionUser {
  firstName: string;
  lastName: string;
  initials: string;
  location: string;
  climbingSince: string;
  level: number;
  levelXp: number;
  levelXpTarget: number;
  lifetimeXp: number;
  /** Coin balance. Placeholder until coins can be earned and spent. */
  coins: number;
  streakDays: number;
  bestStreak: number;
}

export interface AppNotification {
  id: string;
  icon: 'clock' | 'calendar' | 'message' | 'people';
  title: string;
  detail: string;
  link: string;
  unread: boolean;
  /** Set for notifications that come from the API (read state is kept on the server). */
  serverId?: number;
}
