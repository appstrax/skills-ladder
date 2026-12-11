import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

@Component({
  selector: 'app-step-indicator',
  template: `
    <span class="caption">Step {{ step() }} of {{ total() }}</span>
    <span
      class="dots"
      aria-hidden="true">
      @for (s of steps(); track s) {
        <span [class.on]="s <= step()"></span>
      }
    </span>
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 10px;
    }
    .caption {
      font-weight: var(--fw-semibold);
    }
    .dots {
      display: inline-flex;
      gap: 4px;
    }
    .dots span {
      width: 18px;
      height: 4px;
      border-radius: var(--radius-full);
      background: var(--border);
      transition: background var(--dur-base) var(--ease-out);
    }
    .dots span.on {
      background: var(--brand);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StepIndicator {
  readonly step = input.required<number>();
  readonly total = input(3);
  readonly steps = computed(() => Array.from({ length: this.total() }, (_, i) => i + 1));
}
