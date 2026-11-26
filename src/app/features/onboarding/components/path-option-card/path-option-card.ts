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

  readonly moduleCount = computed(() =>
    this.path().rungs.reduce((n, r) => n + r.modules.length, 0)
  );
  readonly courseCount = computed(() =>
    this.path().rungs.reduce((n, r) => n + r.modules.reduce((k, m) => k + m.courses.length, 0), 0)
  );
}
