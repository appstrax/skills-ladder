import { BadgeGroup } from '../models/badge.model';

const b = (mark: string, label: string, bg?: string, fg?: string) => ({
  mark,
  label,
  earned: !!bg,
  bg,
  fg,
});

// Placeholder badge cabinet from the profile design.
export const BADGE_GROUPS: BadgeGroup[] = [
  { title: 'Level ups', total: 10, items: [b('5', 'Level 5', '#EFD653', '#111'), b('10', 'Level 10', '#EFD653', '#111'), b('14', 'Level 14', '#EFD653', '#111'), b('20', 'Level 20')] },
  { title: 'Modules', total: 10, items: [b('M1', 'Linux', '#15803D', '#fff'), b('M2', 'Containers', '#3F6212', '#fff'), b('M3', 'CI/CD', '#3F6212', '#fff'), b('M4', 'Kubernetes', '#F08C1A', '#111')] },
  { title: 'Paths', total: 5, items: [b('PE', 'Path master'), b('x2', 'Second path'), b('100', '100 courses'), b('All', 'Polymath')] },
  { title: 'Streaks and challenges', total: 16, items: [b('7', '7 day streak', '#9A3412', '#fff'), b('10', '10 day streak', '#9A3412', '#fff'), b('W', 'Weekly finisher', '#141B25', '#EFD653'), b('30', '30 day streak')] },
];

/** Mon–Sun activity for the streak strip. 'today' is the current day. */
export const WEEK_ACTIVITY: ('done' | 'today' | 'pending' | 'future')[] = [
  'done', 'done', 'done', 'today', 'pending', 'future', 'future',
];
