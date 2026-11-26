import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type ProgressTone = 'brand' | 'ink' | 'tier' | 'custom';

@Component({
  selector: 'app-progress-bar',
  template: `<span [style.width.%]="clamped()"></span>`,
  styles: `
    :host {
      display: block;
      height: var(--h, 6px);
      border-radius: var(--radius-full);
      background: var(--muted);
      overflow: hidden;
    }
    span {
      display: block;
      height: 100%;
      border-radius: inherit;
      background: var(--fill);
      transition: width var(--dur-slow) var(--ease-out);
    }
    :host(.tone-brand) { --fill: var(--brand); }
    :host(.tone-ink) { --fill: var(--foreground); }
    :host(.tone-tier) { --fill: var(--t-accent); }
  `,
  host: {
    role: 'progressbar',
    '[attr.aria-valuenow]': 'clamped()',
    'aria-valuemin': '0',
    'aria-valuemax': '100',
    '[class]': '"tone-" + tone()',
    '[style.--h.px]': 'height()',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProgressBar {
  readonly value = input(0);
  readonly height = input(6);
  readonly tone = input<ProgressTone>('brand');

  readonly clamped = computed(() => Math.max(0, Math.min(100, this.value())));
}
