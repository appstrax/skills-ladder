import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';

import { CareerPathsService } from '../../../../core/services/career-paths.service';
import { SessionStore } from '../../../../core/state/session.store';
import { formatNumber } from '../../../../core/utils/format.util';
import { Avatar } from '../../../../shared/components/avatar/avatar';
import {
  FilterChipOption,
  FilterChips,
} from '../../../../shared/components/filter-chips/filter-chips';
import { RankId, RANKS, rankForPercent } from '../../../../core/utils/rank.util';
import { LeaderboardEntry } from '../../models/leaderboard.model';
import { LeaderboardService } from '../../services/leaderboard/leaderboard.service';
import { RankRules } from '../rank-rules/rank-rules';

const ALL = 'all';
const TOP = 5;
const RANK_NAMES = Object.fromEntries(RANKS.map((r) => [r.id, r.name])) as Record<RankId, string>;

/** The top of the lifetime leaderboard, with the learner's own place when they are not in it. */
@Component({
  selector: 'app-leaderboard-card',
  imports: [RouterLink, Avatar, FilterChips, RankRules],
  templateUrl: './leaderboard-card.html',
  styleUrl: './leaderboard-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LeaderboardCard {
  private readonly session = inject(SessionStore);
  private readonly paths = inject(CareerPathsService);
  private readonly entries = toSignal(inject(LeaderboardService).getEntries(), { initialValue: [] });

  readonly ranks = RANKS;
  readonly selected = signal(ALL);
  readonly pathOptions: FilterChipOption[] = [
    { value: ALL, label: 'All paths' },
    ...this.paths.paths().map((p) => ({ value: p.name, label: p.name })),
  ];

  /** The learner as a row, from their real progress. Only once they have a path to be ranked on. */
  private readonly me = computed<LeaderboardEntry | null>(() => {
    if (!this.session.pathChosen()) return null;
    const path = this.session.path();
    return {
      initials: this.session.user().initials,
      name: `${this.session.fullName()} (you)`,
      pathName: path.name,
      score: this.session.totalXp(),
      rank: rankForPercent(this.session.pathPercent()),
      isMe: true,
    };
  });

  /** Everyone on the chosen path, best first. A row's place is its index plus one. */
  private readonly board = computed(() => {
    const sel = this.selected();
    const me = this.me();
    return [...this.entries(), ...(me ? [me] : [])]
      .filter((e) => sel === ALL || e.pathName === sel)
      .sort((a, b) => b.score - a.score);
  });

  /** The top few, then the learner's own row when they are further down. */
  readonly rows = computed(() => {
    const board = this.board();
    const mineAt = board.findIndex((e) => e.isMe);
    const shown = board.map((e, i) => ({ e, i })).filter(({ e, i }) => i < TOP || e.isMe);
    return shown.map(({ e, i }) => ({
      ...e,
      pos: i + 1,
      top: !e.isMe && i < 3,
      scoreLabel: formatNumber(e.score),
      rankName: RANK_NAMES[e.rank],
      gapBefore: mineAt > TOP && e.isMe,
    }));
  });

  readonly pathChosen = this.session.pathChosen;
  readonly emptyText = computed(() =>
    this.session.pathChosen()
      ? 'Nobody on this path has ranked yet.'
      : 'Choose a career path to join the leaderboard.'
  );
}
