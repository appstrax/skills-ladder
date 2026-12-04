import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { CareerPath } from '../../../../core/models';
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

  readonly rungCount = computed(() => this.path().rungs.length);
  readonly courseCount = computed(() =>
    this.path().rungs.reduce((n, r) => n + r.courses.length, 0)
  );
}
