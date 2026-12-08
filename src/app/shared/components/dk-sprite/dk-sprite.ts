import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { toPixelRuns } from '../pixel-sprite/pixel-art.util';

/** `kong-tie` and `kong-throw` are Kong in a tie, standing and throwing, for My Path's rung scene. */
export type DkKind = 'kong' | 'kong-tie' | 'kong-throw' | 'jumpman' | 'barrel';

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

const KONG = [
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
];
const KONG_COLOURS = { B: '#8a4b1b', T: '#e8b27a', K: '#000000' };
/** His tie: red, with a gold band like the arcade Kong's. */
const TIE_COLOURS = { ...KONG_COLOURS, R: '#d8343c', G: '#ffcc33' };

/** The tie, by Kong row: from the knot at his neck down his chest. */
const TIE: Record<number, string> = { 5: 'RR', 6: 'RR', 7: 'GG', 8: 'RR' };

/** Kong in his tie, padded to the throwing frame's size so the two swap in place. */
const KONG_TIE = [
  ...Array<string>(3).fill('.'.repeat(14)),
  ...KONG.map((row, y) => `.${TIE[y] ? row.slice(0, 5) + TIE[y] + row.slice(7) : row}.`),
];

/** The same Kong with both arms over his head, a barrel about to leave his hands. */
// prettier-ignore
const KONG_THROW = [
  'TT..........TT',
  'BB..........BB',
  'BB..........BB',
  'BB.BBBBBBBB.BB',
  'BBBBTTTTTTBBBB',
  'BBBTTKTTKTTBBB',
  'BBBTTTTTTTTBBB',
  'BB.BBTTTTBB.BB',
  '.BBBBBRRBBBBB.',
  '...BTTRRTTB...',
  '...BTTGGTTB...',
  '...BBBRRBBB...',
  '....BBBBBB....',
  '....BB..BB....',
];

// Built once; every instance reads from here.
const SPRITES: Record<Exclude<DkKind, 'barrel'>, Sprite> = {
  kong: sprite(KONG, KONG_COLOURS),
  'kong-tie': sprite(KONG_TIE, TIE_COLOURS),
  'kong-throw': sprite(KONG_THROW, TIE_COLOURS),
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

/**
 * Small pixel art from Donkey Kong. Purely decorative. The barrel rolls on its own unless
 * `spinning` is off, for scenes that turn it themselves.
 */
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
        [class.is-spinning]="spinning()"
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
    .barrel.is-spinning {
      animation: spin 1s linear infinite;
    }
    @media (prefers-reduced-motion: reduce) {
      .barrel.is-spinning {
        animation: none;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DkSprite {
  readonly kind = input.required<DkKind>();
  /** The barrel turns by itself. */
  readonly spinning = input(true);

  protected readonly art = computed(() => {
    const kind = this.kind();
    return kind === 'barrel' ? null : SPRITES[kind];
  });
}
