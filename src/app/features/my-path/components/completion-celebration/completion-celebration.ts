import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { PixelSprite } from '../../../../shared/components/pixel-sprite/pixel-sprite';
import {
  BOOT,
  DUST_CLOUD,
  FIST,
  LUMBERJACK_DOWN,
  LUMBERJACK_UP,
  PACMAN_OPEN,
  PACMAN_SHUT,
  SPARKLE,
  STAR,
} from '../../data/celebration-sprites.data';
import { CelebrationScene } from '../../models/celebration.model';
import { CELEBRATION_MS } from '../../utils/celebration.util';

/**
 * Wraps a course card and plays a retro scene over it when given one. The scene sits on a
 * decorative layer that takes no space and no clicks; the card underneath stays usable.
 */
@Component({
  selector: 'app-completion-celebration',
  imports: [PixelSprite],
  templateUrl: './completion-celebration.html',
  styleUrl: './completion-celebration.scss',
  host: {
    '[class]': 'scene() ? "is-" + scene()!.kind + " is-" + scene()!.phase : ""',
    '[style.--celebration-ms.ms]': 'durationMs',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CompletionCelebration {
  readonly scene = input<CelebrationScene | null>(null);

  readonly durationMs = CELEBRATION_MS;
  readonly sprites = {
    pacmanOpen: PACMAN_OPEN,
    pacmanShut: PACMAN_SHUT,
    jackUp: LUMBERJACK_UP,
    jackDown: LUMBERJACK_DOWN,
    cloud: DUST_CLOUD,
    star: STAR,
    fist: FIST,
    boot: BOOT,
    sparkle: SPARKLE,
  };
  /** Pellets in a row across the card for Pac-Man to eat. */
  readonly pellets = [1, 2, 3, 4, 5, 6, 7];
  readonly chips = [1, 2, 3];
  readonly sparkles = [1, 2, 3, 4];
}
