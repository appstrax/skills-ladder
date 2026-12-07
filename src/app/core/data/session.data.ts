import { AppNotification, SessionUser } from '../models';

// Placeholder signed-in user. Swap for the auth/profile API later.
export const MOCK_USER: SessionUser = {
  firstName: 'Jane',
  lastName: 'Doe',
  initials: 'JD',
  location: 'Johannesburg',
  climbingSince: 'March 2026',
  level: 1,
  levelXp: 0,
  levelXpTarget: 2500,
  lifetimeXp: 0,
  coins: 0,
  streakDays: 0,
  bestStreak: 0,
};

// No notifications yet. Swap for a notifications API later.
export const MOCK_NOTIFICATIONS: AppNotification[] = [];
