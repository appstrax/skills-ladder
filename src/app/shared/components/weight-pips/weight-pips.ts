import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Ten pips; the first `weight` are filled with the current tier accent. */
@Component({
  selector: 'app-weight-pips',
  template: `
    @for (on of pips(); track $index) {
      <span [class.on]="on"></span>
    }
  `,
  styles: `
    :host {
      display: grid;
      grid-template-columns: repeat(10, minmax(0, 1fr));
      gap: 3px;
    }
    span {
      height: 6px;
      border-radius: 2px;
      background: var(--muted);
    }
    span.on {
      background: var(--t-accent);
    }
  `,
  host: { 'aria-hidden': 'true' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WeightPips {
  readonly weight = input.required<number>();
  readonly pips = computed(() => Array.from({ length: 10 }, (_, i) => i < this.weight()));
}
