import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';

import { CareerPathsService } from '../../../../core/services/career-paths.service';
import { SessionStore } from '../../../../core/state/session.store';
import { formatNumber } from '../../../../core/utils/format.util';
import { Avatar } from '../../../../shared/components/avatar/avatar';
import {
  FilterChipOption,
  FilterChips,
} from '../../../../shared/components/filter-chips/filter-chips';
import { PageHeader } from '../../../../shared/components/page-header/page-header';
import { ProgressBar } from '../../../../shared/components/progress-bar/progress-bar';
import { RankRules } from '../../components/rank-rules/rank-rules';
import { LeaderboardEntry } from '../../models/leaderboard.model';
import { LeaderboardService, RANKS } from '../../services/leaderboard/leaderboard.service';

const ALL = 'all';

@Component({
  selector: 'app-leaderboard',
  imports: [PageHeader, FilterChips, Avatar, ProgressBar, RankRules],
  templateUrl: './leaderboard.html',
  styleUrl: './leaderboard.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Leaderboard {
  private readonly router = inject(Router);
  private readonly session = inject(SessionStore);
  private readonly paths = inject(CareerPathsService);

  /** ?path=<name> */
  readonly path = input<string>();
  readonly selected = computed(() => this.path() ?? ALL);

  readonly ranks = RANKS;
  readonly entries = toSignal(inject(LeaderboardService).getEntries(), { initialValue: [] });

  readonly pathOptions: FilterChipOption[] = [
    { value: ALL, label: 'All paths' },
    ...this.paths.paths().map((p) => ({ value: p.name, label: p.name })),
  ];

  /** Board with the signed-in learner merged in at their (placeholder) position. */
  readonly board = computed<LeaderboardEntry[]>(() => {
    const me: LeaderboardEntry = {
      initials: this.session.user().initials,
      name: `${this.session.fullName()} (you)`,
      pathName: this.session.path().name,
      coursesDone: 13,
      coursesTotal: 28,
      modules: 4,
      score: 27860,
      rank: 'specialist',
      position: 42,
      isMe: true,
    };
    return [...this.entries(), me].sort((a, b) => b.score - a.score);
  });

  readonly groups = computed(() => {
    const sel = this.selected();
    let pos = 0;
    return this.ranks
      .slice(0, 3)
      .map((rank) => {
        const rows = this.board()
          .filter((e) => e.rank === rank.id && (sel === ALL || e.pathName === sel))
          .map((e) => {
            pos++;
            return {
              ...e,
              pos: e.position ?? pos,
              top: !e.isMe && pos <= 3,
              pct: Math.round((e.coursesDone / e.coursesTotal) * 100),
              scoreLabel: formatNumber(e.score),
            };
          });
        return { rank, rows };
      })
      .filter((g) => g.rows.length > 0);
  });

  onPath(value: string): void {
    this.router.navigate([], {
      queryParams: { path: value === ALL ? null : value },
      replaceUrl: true,
    });
  }
}
