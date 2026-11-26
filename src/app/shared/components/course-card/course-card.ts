import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Course } from '../../../core/models';
import { padWeight, tierClass, tierFor } from '../../../core/utils/tier.util';
import { Icon } from '../icon/icon';
import { ProgressBar } from '../progress-bar/progress-bar';
import { WeightPips } from '../weight-pips/weight-pips';

/**
 * Course tile with the difficulty band.
 * `progress` variant shows a progress bar (dashboard); `catalogue` shows duration/lessons.
 */
@Component({
  selector: 'app-course-card',
  imports: [RouterLink, Icon, ProgressBar, WeightPips],
  templateUrl: './course-card.html',
  styleUrl: './course-card.scss',
  host: { '[class]': 'tierCls()', '[class.is-catalogue]': 'variant() === "catalogue"' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseCard {
  readonly course = input.required<Course>();
  readonly variant = input<'progress' | 'catalogue'>('progress');

  readonly tier = computed(() => tierFor(this.course().weight));
  readonly tierCls = computed(() => tierClass(this.course().weight));
  readonly weightPad = computed(() => padWeight(this.course().weight));
  readonly bandHeight = computed(() =>
    this.variant() === 'catalogue' ? 88 + this.course().weight * 4 : 84
  );
  readonly numSize = computed(() =>
    this.variant() === 'catalogue' ? 64 + this.course().weight * 4 : 76
  );
}
