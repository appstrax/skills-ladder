import { AppNotification, SessionUser } from '../models';

// Placeholder signed-in user. Swap for the auth/profile API later.
export const MOCK_USER: SessionUser = {
  firstName: 'Jane',
  lastName: 'Doe',
  initials: 'JD',
  location: 'Johannesburg',
  climbingSince: 'March 2026',
  level: 14,
  levelXp: 2160,
  levelXpTarget: 2500,
  lifetimeXp: 8660,
  streakDays: 12,
  bestStreak: 21,
};

export const MOCK_NOTIFICATIONS: AppNotification[] = [
  { id: 'n1', icon: 'clock', title: 'Daily challenge open', detail: '6h left to keep your streak', link: '/dashboard', unread: true },
  { id: 'n2', icon: 'calendar', title: 'Weekly challenge ends Sunday', detail: '2 lessons to go', link: '/courses', unread: true },
  { id: 'n3', icon: 'message', title: '2 replies to your post', detail: 'In Platform Engineering', link: '/dashboard', unread: true },
];
