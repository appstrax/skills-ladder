import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { PixelSprite } from '../../../../shared/components/pixel-sprite/pixel-sprite';
import { BARREL, BONK, KONG_IDLE, KONG_THROW } from '../../data/celebration-sprites.data';
import { Point } from '../../utils/glide.util';
import { BARREL_FLIGHT_MS, barrelDelayMs, rungSceneMs } from '../../utils/celebration.util';

/** Where a barrel lands, from the top centre of the rung box. */
export interface BarrelTarget {
  dx: number;
  dy: number;
}

/**
 * Kong's scene for a finished rung: he drops onto the rung box, throws a barrel at each finished
 * course, then leaves. Placed at the rung box's top centre; takes no space and no clicks.
 */
@Component({
  selector: 'app-rung-celebration',
  imports: [PixelSprite],
  templateUrl: './rung-celebration.html',
  styleUrl: './rung-celebration.scss',
  host: {
    'aria-hidden': 'true',
    '[style.--rung-scene-ms.ms]': 'sceneMs()',
    '[style.--flight-ms.ms]': 'flightMs',
    '[style.--barrels]': 'barrels().length',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RungCelebration {
  readonly barrels = input.required<readonly BarrelTarget[]>();

  readonly sceneMs = computed(() => rungSceneMs(this.barrels().length));
  readonly flightMs = BARREL_FLIGHT_MS;
  readonly delay = barrelDelayMs;
  readonly spin = barrelSpinDeg;
  readonly sprites = { idle: KONG_IDLE, throw: KONG_THROW, barrel: BARREL, bonk: BONK };
}

/** How far above the rung box a barrel leaves Kong's hands; matches `barrel-roll` in the SCSS. */
const THROW_HEIGHT_PX = 125;
/** Distance a 50px barrel rolls in one turn. */
const BARREL_CIRCUMFERENCE_PX = Math.PI * 50;

/** How far a barrel turns on its way: down the trunk, then along the branch, rolling forwards. */
export function barrelSpinDeg({ dx, dy }: BarrelTarget): number {
  const rolled = Math.abs(dy + THROW_HEIGHT_PX) + Math.abs(dx);
  return (dx < 0 ? -1 : 1) * (rolled / BARREL_CIRCUMFERENCE_PX) * 360;
}

/** A barrel's target: a card's centre measured from the rung box's top centre. */
export function barrelTarget(rungTop: Point, cardCentre: Point): BarrelTarget {
  return { dx: cardCentre.x - rungTop.x, dy: cardCentre.y - rungTop.y };
}
