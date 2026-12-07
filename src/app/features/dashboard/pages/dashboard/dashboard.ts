import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import { CareerPathsService } from '../../../../core/services/career-paths.service';
import { ThemeService } from '../../../../core/theme/theme.service';
import { SessionStore } from '../../../../core/state/session.store';
import { formatNumber } from '../../../../core/utils/format.util';
import { Icon } from '../../../../shared/components/icon/icon';
import { IconName } from '../../../../shared/components/icon/icon.registry';
import { SectionHead } from '../../../../shared/components/section-head/section-head';
import { OnboardingChecklist } from '../../../company-onboarding/components/onboarding-checklist/onboarding-checklist';
import { WeeklyChallenge } from '../../components/weekly-challenge/weekly-challenge';
import { DkBackdrop } from '../../components/dk-backdrop/dk-backdrop';
import { DkFloor } from '../../components/dk-floor/dk-floor';
import { HeroCard } from '../../components/hero-card/hero-card';
import { LeaderboardCard } from '../../components/leaderboard-card/leaderboard-card';

interface Stat {
  icon: IconName;
  value: string;
  label: string;
  note: string;
}

@Component({
  selector: 'app-dashboard',
  imports: [
    Icon,
    SectionHead,
    HeroCard,
    WeeklyChallenge,
    OnboardingChecklist,
    DkBackdrop,
    LeaderboardCard,
    DkFloor,
  ],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Dashboard {
  protected readonly session = inject(SessionStore);
  protected readonly theme = inject(ThemeService);
  private readonly paths = inject(CareerPathsService);

  private readonly pathCourses = computed(() =>
    this.paths.coursesFor(this.session.pathId(), this.session.courseRecords())
  );
  readonly inProgressCount = computed(
    () => this.pathCourses().filter((c) => c.status === 'progress').length
  );
  /** The course furthest along, or the first one to start when none is under way. */
  readonly heroCourse = computed(() => {
    const all = this.pathCourses();
    return (
      all.filter((c) => c.status === 'progress').sort((a, b) => b.progress - a.progress)[0] ??
      all.find((c) => c.status === 'open') ??
      null
    );
  });

  /** For example "Rung 2 of 6 · Threat modelling". */
  readonly rungLabel = computed(() => {
    const rungs = this.session.path().rungs;
    const i = this.session.currentRungIndex();
    return `Rung ${i + 1} of ${rungs.length} · ${rungs[i]?.name ?? ''}`;
  });

  readonly stats = computed<Stat[]>(() => {
    const user = this.session.user();
    const stats: Stat[] = [
      {
        icon: 'trophy',
        value: formatNumber(this.session.totalXp()),
        label: 'Total XP',
        note: `Level ${user.level}`,
      },
      {
        icon: 'coins',
        value: formatNumber(user.coins),
        label: 'Coins',
        note: 'Your balance',
      },
    ];
    if (this.session.pathChosen()) {
      stats.push(
        {
          icon: 'ladder',
          value: `${this.session.pathPercent()}%`,
          label: 'Path complete',
          note: this.session.path().name,
        },
        {
          icon: 'check',
          value: `${this.session.finishedCount()}`,
          label: 'Courses finished',
          note: `${this.inProgressCount()} in progress`,
        }
      );
    }
    return stats;
  });
}
