import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Location } from '@angular/common';
import { RouterLink } from '@angular/router';

import { CareerPathsService } from '../../../../core/services/career-paths.service';
import { SessionStore } from '../../../../core/state/session.store';
import { PROGRESS_LABEL } from '../../../../core/utils/path-progress.util';
import { padWeight, tierClass, tierFor } from '../../../../core/utils/tier.util';
import { Icon } from '../../../../shared/components/icon/icon';
import { ProgressBar } from '../../../../shared/components/progress-bar/progress-bar';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { WeightPips } from '../../../../shared/components/weight-pips/weight-pips';

/** Placeholder course page: summary, module siblings and the primary action. */
@Component({
  selector: 'app-course-details',
  imports: [RouterLink, Icon, ProgressBar, WeightPips],
  templateUrl: './course-details.html',
  styleUrl: './course-details.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseDetails {
  private readonly paths = inject(CareerPathsService);
  private readonly session = inject(SessionStore);
  private readonly toast = inject(ToastService);
  private readonly location = inject(Location);

  /** Route param `:id` — `<pathId>.<rung>.<module>.<course>` */
  readonly id = input.required<string>();

  readonly pathId = computed(() => this.id().split('.')[0]);
  readonly isMine = computed(() => this.pathId() === this.session.pathId());
  readonly all = computed(() => this.paths.coursesFor(this.pathId(), this.isMine()));
  readonly course = computed(() => this.all().find((c) => c.id === this.id()) ?? null);

  readonly siblings = computed(() => {
    const c = this.course();
    if (!c) return [];
    return this.all().filter(
      (s) => s.rungIndex === c.rungIndex && s.moduleIndex === c.moduleIndex
    );
  });

  readonly tier = computed(() => tierFor(this.course()?.weight ?? 1));
  readonly tierCls = computed(() => tierClass(this.course()?.weight ?? 1));
  readonly weightPad = computed(() => padWeight(this.course()?.weight ?? 1));
  readonly statusLabel = computed(() => PROGRESS_LABEL[this.course()?.status ?? 'open']);
  readonly moduleLink = computed(() => {
    const c = this.course();
    return c
      ? { path: ['/my-path', c.pathId], query: { module: `${c.rungIndex}-${c.moduleIndex}` } }
      : null;
  });

  readonly cta = computed(() => {
    switch (this.course()?.status) {
      case 'done':
        return 'Review this course';
      case 'progress':
        return 'Continue course';
      case 'locked':
        return 'See what unlocks it';
      default:
        return 'Start course';
    }
  });

  readonly outline = computed(() =>
    Array.from({ length: this.course()?.lessons ?? 0 }, (_, i) => {
      const c = this.course()!;
      const doneLessons = Math.round((c.progress / 100) * c.lessons);
      return { n: i + 1, done: i < doneLessons, current: i === doneLessons && c.status === 'progress' };
    })
  );

  readonly tierClassOf = tierClass;

  back(): void {
    this.location.back();
  }

  primary(): void {
    const c = this.course();
    if (!c) return;
    if (c.status === 'locked') {
      this.toast.show(`Finish ${c.rungIndex > 0 ? 'the rung before' : 'Foundations'} to unlock this`, 'info');
    } else if (c.status === 'done') {
      this.toast.show('Head to the team feed on your dashboard to review it', 'info');
    } else {
      // Placeholder: the course player will open here.
      this.toast.show('Course player coming soon', 'info');
    }
  }
}
