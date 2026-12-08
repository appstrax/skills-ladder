import { ChangeDetectionStrategy, Component } from '@angular/core';

import { DkSprite } from '../../../../shared/components/dk-sprite/dk-sprite';

/** Faint girders, ladders and rolling barrels behind the page. Purely decorative. */
@Component({
  selector: 'app-dk-backdrop',
  imports: [DkSprite],
  template: `
    @for (g of girders; track g.top) {
      <div
        class="girder"
        [style.top]="g.top"
        [style.--tilt]="g.tilt"
        [style.--dir]="g.dir">
        @for (n of [0, 1]; track n) {
          <span
            class="barrel"
            [style.--n]="n"
            ><app-dk-sprite kind="barrel"
          /></span>
        }
      </div>
    }
    @for (l of ladders; track l.left) {
      <span
        class="ladder"
        [style.left]="l.left"
        [style.top]="l.top"
        [style.height]="l.height"></span>
    }
  `,
  styleUrl: './dk-backdrop.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DkBackdrop {
  protected readonly girders = [
    { top: '20%', tilt: '2deg', dir: 'normal' },
    { top: '50%', tilt: '-2deg', dir: 'reverse' },
    { top: '80%', tilt: '2deg', dir: 'normal' },
  ];
  protected readonly ladders = [
    { left: '7%', top: '21%', height: '30%' },
    { left: '90%', top: '51%', height: '30%' },
  ];
}
