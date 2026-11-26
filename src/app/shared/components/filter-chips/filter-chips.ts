import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

export interface FilterChipOption<T = string> {
  value: T;
  label: string;
  /** Optional colour dot (any CSS colour / var). */
  dot?: string;
}

/** Row of pill filters; the selected one turns black. */
@Component({
  selector: 'app-filter-chips',
  template: `
    @for (o of options(); track o.value) {
      <button
        type="button"
        [class.on]="o.value === value()"
        [attr.aria-pressed]="o.value === value()"
        (click)="value.set(o.value)">
        @if (o.dot) {
          <span
            class="dot"
            [style.background]="o.dot"></span>
        }
        {{ o.label }}
      </button>
    }
  `,
  styleUrl: './filter-chips.scss',
  host: { role: 'group', '[class.compact]': 'compact()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FilterChips<T = string> {
  readonly options = input.required<FilterChipOption<T>[]>();
  readonly value = model.required<T>();
  readonly compact = input(false);
}
