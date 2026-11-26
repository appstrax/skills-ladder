import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { avatarSlot } from '../../../core/utils/format.util';

/** Initials avatar. `me` uses the signed-in learner colours. */
@Component({
  selector: 'app-avatar',
  template: `{{ initials() }}`,
  styleUrl: './avatar.scss',
  host: {
    '[class]': 'colourClass()',
    '[class.is-ringed]': 'ringed()',
    '[style.--size.px]': 'size()',
    'aria-hidden': 'true',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Avatar {
  readonly initials = input.required<string>();
  /** Used to pick a stable colour. Defaults to the initials. */
  readonly seed = input<string>();
  readonly size = input(40);
  readonly me = input(false);
  readonly ringed = input(false);
  readonly muted = input(false);

  readonly colourClass = computed(() => {
    if (this.me()) return 'avatar-me';
    if (this.muted()) return 'avatar-muted';
    return `avatar-${avatarSlot(this.seed() ?? this.initials())}`;
  });
}
