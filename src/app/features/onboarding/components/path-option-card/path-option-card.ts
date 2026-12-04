import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { CareerPath } from '../../../../core/models';
import { sortedMilestones } from '../../../../core/utils/path-progress.util';
import { Icon } from '../../../../shared/components/icon/icon';

@Component({
  selector: 'app-path-option-card',
  imports: [Icon],
  templateUrl: './path-option-card.html',
  styleUrl: './path-option-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PathOptionCard {
  readonly path = input.required<CareerPath>();
  readonly selected = input(false);
  readonly picked = output<string>();

  /** The career stages the path leads to; every path has the same rung and course counts. */
  readonly stages = computed(() => sortedMilestones(this.path()).map((m) => m.title));
}
