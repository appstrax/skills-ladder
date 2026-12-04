import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { toPixelRuns } from './pixel-art.util';

/**
 * Decorative pixel art from rows of palette letters. Each letter is coloured by the CSS custom
 * property `--pixel-<letter>` (e.g. `--pixel-K`), set by whoever places the sprite, so sprites
 * take colours from design tokens. Sized by CSS: give the host a width or height.
 */
@Component({
  selector: 'app-pixel-sprite',
  template: `
    <svg
      [attr.viewBox]="viewBox()"
      preserveAspectRatio="none"
      shape-rendering="crispEdges">
      @for (r of runs(); track $index) {
        <rect
          [attr.x]="r.x"
          [attr.y]="r.y"
          [attr.width]="r.w"
          height="1"
          [style.fill]="'var(--pixel-' + r.cell + ')'" />
      }
    </svg>
  `,
  styles: `
    :host {
      display: block;
      line-height: 0;
    }
    svg {
      width: 100%;
      height: 100%;
    }
  `,
  host: { 'aria-hidden': 'true' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PixelSprite {
  readonly rows = input.required<readonly string[]>();

  readonly runs = computed(() => toPixelRuns(this.rows()));
  readonly viewBox = computed(() => `0 0 ${this.rows()[0]?.length ?? 0} ${this.rows().length}`);
}
