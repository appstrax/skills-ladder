import { Injectable } from '@angular/core';
import { Observable, of } from 'rxjs';

import { LeaderboardEntry, Rank } from '../../models/leaderboard.model';

export const RANKS: Rank[] = [
  { id: 'master', name: 'Master', short: 'M', rule: '80% or more of one path' },
  { id: 'expert', name: 'Expert', short: 'E', rule: '60 to 79% of one path' },
  { id: 'specialist', name: 'Specialist', short: 'S', rule: '40 to 59% of one path' },
  { id: 'practitioner', name: 'Practitioner', short: 'P', rule: '20 to 39% of one path' },
  { id: 'apprentice', name: 'Apprentice', short: 'A', rule: 'Under 20% of one path' },
];

// Placeholder board from the design. The signed-in learner's row is added by the page.
const ENTRIES: LeaderboardEntry[] = [
  { initials: 'SN', name: 'Sipho Ndlovu', pathName: 'Cloud Operations', coursesDone: 28, coursesTotal: 28, modules: 10, score: 64880, rank: 'master' },
  { initials: 'AK', name: 'Amahle Khumalo', pathName: 'Security', coursesDone: 25, coursesTotal: 28, modules: 9, score: 58310, rank: 'master' },
  { initials: 'TV', name: 'Tanya van Wyk', pathName: 'Solutions Architecture', coursesDone: 23, coursesTotal: 28, modules: 8, score: 53020, rank: 'master' },
  { initials: 'JP', name: 'Johan Pretorius', pathName: 'Platform Engineering', coursesDone: 20, coursesTotal: 28, modules: 7, score: 46900, rank: 'expert' },
  { initials: 'NM', name: 'Naledi Mokoena', pathName: 'Customer Rollout', coursesDone: 18, coursesTotal: 28, modules: 7, score: 41760, rank: 'expert' },
  { initials: 'KR', name: 'Kabelo Radebe', pathName: 'Security', coursesDone: 17, coursesTotal: 28, modules: 6, score: 38240, rank: 'expert' },
  { initials: 'MB', name: 'Megan Botha', pathName: 'Solutions Architecture', coursesDone: 15, coursesTotal: 28, modules: 6, score: 33150, rank: 'specialist' },
  { initials: 'TS', name: 'Thabo Sithole', pathName: 'Customer Rollout', coursesDone: 12, coursesTotal: 28, modules: 5, score: 25090, rank: 'specialist' },
];

@Injectable({ providedIn: 'root' })
export class LeaderboardService {
  getEntries(): Observable<LeaderboardEntry[]> {
    return of(ENTRIES);
  }
}
