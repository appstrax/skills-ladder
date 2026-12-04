import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { toPixelRuns } from '../../../../shared/components/pixel-sprite/pixel-art.util';

export type DkKind = 'kong' | 'jumpman' | 'barrel';

interface Sprite {
  box: string;
  /** One path per colour. */
  paths: { d: string; fill: string }[];
}

function sprite(rows: string[], palette: Record<string, string>): Sprite {
  return {
    box: `0 0 ${rows[0].length} ${rows.length}`,
    paths: Object.entries(palette).map(([cell, fill]) => ({
      fill,
      d: toPixelRuns(rows)
        .filter((run) => run.cell === cell)
        .map((r) => `M${r.x} ${r.y}h${r.w}v1h-${r.w}z`)
        .join(''),
    })),
  };
}

// Built once; every instance reads from here.
const SPRITES: Record<'kong' | 'jumpman', Sprite> = {
  kong: sprite(
    [
      '..BBBBBBBB..',
      '.BBTTTTTTBB.',
      '.BTTKTTKTTB.',
      '.BTTTTTTTTB.',
      '..BBTTTTBB..',
      'BBBBBBBBBBBB',
      'BBBTTBBTTBBB',
      'BBBTTBBTTBBB',
      'BBBBBBBBBBBB',
      'BB.BBBBBB.BB',
      'BB.BB..BB.BB',
    ],
    { B: '#8a4b1b', T: '#e8b27a', K: '#000000' }
  ),
  jumpman: sprite(
    [
      '..RRRR..',
      '.RRRRRR.',
      '.SSSKSS.',
      '.SSSSSS.',
      'RRBBBBRR',
      'RRBBBBRR',
      '.BBBBBB.',
      '.BB..BB.',
      'BB....BB',
    ],
    { R: '#e03c3c', S: '#f2b98a', K: '#000000', B: '#2a4fd6' }
  ),
};

/** Small pixel art from Donkey Kong. Purely decorative. The barrel rolls on its own. */
@Component({
  selector: 'app-dk-sprite',
  template: `
    @if (art(); as a) {
      <svg
        [attr.viewBox]="a.box"
        shape-rendering="crispEdges"
        aria-hidden="true">
        @for (p of a.paths; track p.fill) {
          <path
            [attr.d]="p.d"
            [attr.fill]="p.fill" />
        }
      </svg>
    } @else {
      <svg
        class="barrel"
        viewBox="0 0 10 10"
        aria-hidden="true">
        <circle
          cx="5"
          cy="5"
          r="4.6"
          fill="#c8741c"
          stroke="#5a2d0c"
          stroke-width="0.8" />
        <rect
          x="4"
          y="0.4"
          width="2"
          height="9.2"
          fill="#5a2d0c" />
      </svg>
    }
  `,
  styles: `
    :host {
      display: inline-block;
      line-height: 0;
    }
    svg {
      width: 100%;
      height: 100%;
    }
    .barrel {
      animation: spin 1s linear infinite;
    }
    @media (prefers-reduced-motion: reduce) {
      .barrel {
        animation: none;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DkSprite {
  readonly kind = input.required<DkKind>();

  protected readonly art = computed(() => {
    const kind = this.kind();
    return kind === 'barrel' ? null : SPRITES[kind];
  });
}
