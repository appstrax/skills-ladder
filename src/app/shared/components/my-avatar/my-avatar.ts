import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';

import { SessionStore } from '../../../core/state/session.store';
import { Avatar } from '../avatar/avatar';
import { CharacterSprite } from '../character-sprite/character-sprite';

/** The signed-in user's own avatar: their character, or their initials until they have chosen one. */
@Component({
  selector: 'app-my-avatar',
  imports: [Avatar, CharacterSprite],
  template: `
    @if (session.character(); as c) {
      <span
        class="sprite"
        [style.width.px]="size()"
        [style.height.px]="size()"
        [style.box-shadow]="ring() ? '0 0 0 ' + ring() + 'px var(--brand)' : null">
        <app-character-sprite
          [character]="c"
          [look]="session.characterLook()"
          [size]="spriteSize() ?? size()" />
      </span>
    } @else {
      <app-avatar
        [initials]="session.user().initials"
        [me]="true"
        [ringed]="ring() > 0"
        [size]="size()" />
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
      /* No gap under it from the line the avatar would otherwise sit on. */
      vertical-align: top;
    }
    .sprite {
      display: grid;
      place-items: center;
      overflow: hidden;
      border-radius: var(--radius-full);
      background: var(--brand-muted);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MyAvatar {
  protected readonly session = inject(SessionStore);
  /** The width and height of the avatar. */
  readonly size = input(40);
  /** The character's own size when it sits inside a larger frame; the avatar's size by default. */
  readonly spriteSize = input<number | null>(null);
  /** The width in pixels of the brand-coloured ring around it; none by default. */
  readonly ring = input(0);
}
