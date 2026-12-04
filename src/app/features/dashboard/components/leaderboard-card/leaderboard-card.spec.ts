import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { DEFAULT_PATH_ID } from '../../../../core/data/career-paths.data';
import { SessionStore } from '../../../../core/state/session.store';
import { LeaderboardEntry } from '../../models/leaderboard.model';
import { LeaderboardService } from '../../services/leaderboard/leaderboard.service';
import { LeaderboardCard } from './leaderboard-card';

/** Learners ahead of everyone, so the learner lands below them. */
function ahead(n: number): LeaderboardEntry[] {
  return Array.from({ length: n }, (_, i) => ({
    initials: 'XX',
    name: `Learner ${i}`,
    pathName: 'Security',
    score: 1_000_000 - i,
    rank: 'master' as const,
  }));
}

function card(entries: LeaderboardEntry[], chooser = true) {
  TestBed.configureTestingModule({
    providers: [{ provide: LeaderboardService, useValue: { getEntries: () => of(entries) } }],
  });
  const session = TestBed.inject(SessionStore);
  if (chooser) {
    session.skipCompanyOnboarding();
    session.choosePath(DEFAULT_PATH_ID);
  }
  return TestBed.createComponent(LeaderboardCard).componentInstance;
}

describe('LeaderboardCard', () => {
  it('is empty with nobody on it and no path chosen', () => {
    const c = card([], false);
    expect(c.rows()).toEqual([]);
    expect(c.emptyText()).toMatch(/career path/i);
  });

  it('shows just the learner when they are the only one', () => {
    const rows = card([]).rows();
    expect(rows).toHaveLength(1);
    expect(rows[0].isMe).toBe(true);
    expect(rows[0].pos).toBe(1);
    expect(rows[0].gapBefore).toBe(false);
  });

  it('keeps the learner in the top five without a gap', () => {
    const rows = card(ahead(3)).rows();
    expect(rows.map((r) => r.pos)).toEqual([1, 2, 3, 4]);
    expect(rows[3].isMe).toBe(true);
    expect(rows.some((r) => r.gapBefore)).toBe(false);
  });

  it('adds the learner right after the top five when they are sixth, with no gap', () => {
    const rows = card(ahead(5)).rows();
    expect(rows).toHaveLength(6);
    expect(rows[5]).toMatchObject({ isMe: true, pos: 6, gapBefore: false });
  });

  it('adds the learner below a gap when they are further down', () => {
    const rows = card(ahead(8)).rows();
    expect(rows).toHaveLength(6);
    expect(rows[5]).toMatchObject({ isMe: true, pos: 9, gapBefore: true });
  });

  it('filters by path', () => {
    const c = card(ahead(3));
    c.selected.set('Nope');
    expect(c.rows()).toEqual([]);
  });
});
