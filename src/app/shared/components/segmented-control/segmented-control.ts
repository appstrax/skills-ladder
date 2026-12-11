import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

export interface SegmentOption<T = string> {
  value: T;
  label: string;
}

/** Pill-in-a-track toggle ("Latest | My path | Best value first"). */
@Component({
  selector: 'app-segmented-control',
  template: `
    @for (o of options(); track o.value) {
      <button
        type="button"
        [class.on]="o.value === value()"
        [attr.aria-pressed]="o.value === value()"
        (click)="value.set(o.value)">
        {{ o.label }}
      </button>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      gap: 4px;
      padding: 4px;
      border-radius: var(--radius-md);
      background: var(--muted);
    }
    button {
      height: 32px;
      padding: 0 14px;
      border: 0;
      border-radius: var(--radius-sm);
      background: transparent;
      color: var(--muted-foreground);
      font-size: var(--text-sm);
      font-weight: var(--fw-semibold);
      cursor: pointer;
      transition: background var(--dur-fast) var(--ease-out), color var(--dur-fast) var(--ease-out);
    }
    button.on {
      background: var(--card);
      color: var(--foreground);
      box-shadow: 0 0 0 1px var(--border);
    }
  `,
  host: { role: 'group' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SegmentedControl<T = string> {
  readonly options = input.required<SegmentOption<T>[]>();
  readonly value = model.required<T>();
}
