import { ChangeDetectionStrategy, Component } from '@angular/core';

import { DkSprite } from '../../../../shared/components/dk-sprite/dk-sprite';

/** Seconds into the roll each barrel starts, so they are spread along the girder. */
const DELAYS = [-2, -5.5];

/** A girder with Donkey Kong at the right end, rolling barrels along it. Purely decorative. */
@Component({
  selector: 'app-dk-floor',
  imports: [DkSprite],
  template: `
    @for (delay of delays; track delay) {
      <span
        class="barrel"
        [style.animation-delay.s]="delay"
        ><app-dk-sprite kind="barrel"
      /></span>
    }
    <app-dk-sprite
      class="kong"
      kind="kong" />
  `,
  styleUrl: './dk-floor.scss',
  host: { 'aria-hidden': 'true' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DkFloor {
  protected readonly delays = DELAYS;
}
