import { Injectable } from '@angular/core';
import { Observable, of } from 'rxjs';

import { LeaderboardEntry } from '../../models/leaderboard.model';

// No board yet: other learners will come from the API once there is a database. The signed-in
// learner's own row is added by the leaderboard card.
const ENTRIES: LeaderboardEntry[] = [];

@Injectable({ providedIn: 'root' })
export class LeaderboardService {
  getEntries(): Observable<LeaderboardEntry[]> {
    return of(ENTRIES);
  }
}
