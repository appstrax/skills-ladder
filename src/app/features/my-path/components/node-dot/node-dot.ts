import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { ProgressState } from '../../../../core/models';

/** Status circle: filled = done, ringed = in progress, outline = open/locked. */
@Component({
  selector: 'app-node-dot',
  template: `<ng-content />`,
  styles: `
    :host {
      --size: 24px;
      flex: none;
      width: var(--size);
      height: var(--size);
      border-radius: var(--radius-full);
      display: grid;
      place-items: center;
      font-size: calc(var(--size) * 0.42);
      font-weight: var(--fw-heavy);
      background: var(--card);
      color: var(--muted-foreground);
      border: 2px solid var(--border);
      transition: background var(--dur-base) var(--ease-out);
    }
    :host(.is-done) {
      background: var(--brand);
      color: var(--brand-foreground);
      border: 0;
    }
    :host(.is-progress) {
      color: var(--foreground);
      border: 3px solid var(--brand);
    }
    :host(.is-diamond) {
      border-radius: 7px;
      transform: rotate(45deg);
    }
  `,
  host: {
    '[class]': '"is-" + state()',
    '[class.is-diamond]': 'diamond()',
    '[style.--size.px]': 'size()',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NodeDot {
  readonly state = input.required<ProgressState>();
  readonly size = input(24);
  readonly diamond = input(false);
}
