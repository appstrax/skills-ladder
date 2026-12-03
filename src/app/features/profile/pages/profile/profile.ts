import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { CareerPathsService } from '../../../../core/services/career-paths.service';
import { SessionStore } from '../../../../core/state/session.store';
import { formatNumber } from '../../../../core/utils/format.util';
import { Avatar } from '../../../../shared/components/avatar/avatar';
import { CharacterSprite } from '../../../../shared/components/character-sprite/character-sprite';
import { ProgressBar } from '../../../../shared/components/progress-bar/progress-bar';
import { SectionHead } from '../../../../shared/components/section-head/section-head';
import { BadgeCabinet } from '../../components/badge-cabinet/badge-cabinet';
import { RungProgress } from '../../components/rung-progress/rung-progress';
import { StreakWeek } from '../../components/streak-week/streak-week';
import { OnboardingChecklist } from '../../../company-onboarding/components/onboarding-checklist/onboarding-checklist';
import { BADGE_GROUPS, WEEK_ACTIVITY } from '../../data/badges.data';

@Component({
  selector: 'app-profile',
  imports: [
    RouterLink,
    Avatar,
    CharacterSprite,
    ProgressBar,
    SectionHead,
    BadgeCabinet,
    RungProgress,
    StreakWeek,
    OnboardingChecklist,
  ],
  templateUrl: './profile.html',
  styleUrl: './profile.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Profile {
  protected readonly session = inject(SessionStore);
  private readonly paths = inject(CareerPathsService);

  readonly badges = BADGE_GROUPS;
  readonly week = WEEK_ACTIVITY;

  readonly courses = computed(() =>
    this.paths.coursesFor(this.session.pathId(), this.session.courseRecords())
  );
  readonly coursesDone = computed(() => this.courses().filter((c) => c.status === 'done').length);
  readonly modulesTotal = computed(() =>
    this.session.path().rungs.reduce((n, r) => n + r.modules.length, 0)
  );
  readonly modulesDone = computed(() => {
    const done = new Set<string>();
    const all = new Map<string, number>();
    this.courses().forEach((c) => {
      const key = `${c.rungIndex}-${c.moduleIndex}`;
      all.set(key, (all.get(key) ?? 0) + 1);
      if (c.status === 'done') done.add(key + ':' + c.id);
    });
    return [...all.entries()].filter(
      ([key, count]) => [...done].filter((d) => d.startsWith(key + ':')).length === count
    ).length;
  });
  readonly coursesToNextRank = computed(() => {
    // Expert starts at 60% of the path.
    const target = Math.ceil(this.courses().length * 0.6);
    return Math.max(0, target - this.coursesDone());
  });
  readonly rankProgress = computed(() =>
    Math.round((this.coursesDone() / Math.ceil(this.courses().length * 0.6)) * 100)
  );
  readonly levelPct = computed(() =>
    Math.round((this.session.user().levelXp / this.session.user().levelXpTarget) * 100)
  );
  readonly xpLabel = computed(() => formatNumber(this.session.totalXp()));
  /** Rung being worked on; the top rung once the whole ladder is done. */
  readonly rung = computed(() => {
    const current = this.session.currentRungIndex();
    return current < 0 ? this.session.path().rungs.length : current + 1;
  });

  readonly format = formatNumber;
}
