import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import { CareerPathsService } from '../../../../core/services/career-paths.service';
import { SessionStore } from '../../../../core/state/session.store';
import { formatNumber } from '../../../../core/utils/format.util';
import { CourseCard } from '../../../../shared/components/course-card/course-card';
import { Icon } from '../../../../shared/components/icon/icon';
import { IconName } from '../../../../shared/components/icon/icon.registry';
import { SectionHead } from '../../../../shared/components/section-head/section-head';
import { OnboardingChecklist } from '../../../company-onboarding/components/onboarding-checklist/onboarding-checklist';
import { RungProgress } from '../../../profile/components/rung-progress/rung-progress';
import { WeeklyChallenge } from '../../components/weekly-challenge/weekly-challenge';
import { DkBackdrop } from '../../components/dk-backdrop/dk-backdrop';
import { DkSprite } from '../../components/dk-sprite/dk-sprite';
import { HeroCard } from '../../components/hero-card/hero-card';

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
    CourseCard,
    HeroCard,
    WeeklyChallenge,
    OnboardingChecklist,
    RungProgress,
    DkBackdrop,
    DkSprite,
  ],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Dashboard {
  protected readonly session = inject(SessionStore);
  private readonly paths = inject(CareerPathsService);

  /** In-progress courses on my path, topped up with the next ones to start. */
  readonly continueCourses = computed(() => {
    const all = this.paths.coursesFor(this.session.pathId(), this.session.courseRecords());
    const inProgress = all
      .filter((c) => c.status === 'progress')
      .sort((a, b) => b.progress - a.progress);
    const next = all.filter((c) => c.status === 'open');
    return [...inProgress, ...next].slice(0, 3);
  });

  readonly heroCourse = computed(() => this.continueCourses()[0] ?? null);
  readonly inProgressCount = computed(
    () => this.continueCourses().filter((c) => c.status === 'progress').length
  );

  /** For example "Rung 2 of 6 · Threat modelling". */
  readonly rungLabel = computed(() => {
    const rungs = this.session.path().rungs;
    const i = this.session.currentRungIndex();
    return `Rung ${i + 1} of ${rungs.length} · ${rungs[i]?.name ?? ''}`;
  });

  private readonly finishedCount = computed(
    () => Object.values(this.session.courseRecords()).filter((r) => r.progress === 100).length
  );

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
          value: `${this.finishedCount()}`,
          label: 'Courses finished',
          note: `${this.inProgressCount()} in progress`,
        }
      );
    }
    return stats;
  });
}
