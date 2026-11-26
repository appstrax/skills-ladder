import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { BadgeGroup } from '../../models/badge.model';

@Component({
  selector: 'app-badge-cabinet',
  templateUrl: './badge-cabinet.html',
  styleUrl: './badge-cabinet.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BadgeCabinet {
  readonly groups = input.required<BadgeGroup[]>();

  readonly earned = computed(() =>
    this.groups().reduce((n, g) => n + g.items.filter((b) => b.earned).length, 0)
  );
  readonly total = computed(() => this.groups().reduce((n, g) => n + g.total, 0));

  earnedIn(g: BadgeGroup): number {
    return g.items.filter((b) => b.earned).length;
  }
}
