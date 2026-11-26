import { ChangeDetectionStrategy, Component, input } from '@angular/core';

type DayState = 'done' | 'today' | 'pending' | 'future';

@Component({
  selector: 'app-streak-week',
  template: `
    @for (d of days(); track $index) {
      <div class="stack day">
        <span
          class="dot"
          [class]="'is-' + d"></span>
        {{ labels[$index] }}
      </div>
    }
  `,
  styles: `
    :host {
      display: grid;
      grid-template-columns: repeat(7, minmax(0, 1fr));
      gap: 6px;
      text-align: center;
      font-size: var(--text-2xs);
      font-weight: var(--fw-semibold);
      color: var(--muted-foreground);
    }
    .day {
      align-items: center;
      gap: 6px;
    }
    .dot {
      width: 30px;
      height: 30px;
      border-radius: var(--radius-full);
      background: var(--muted);
    }
    .dot.is-done,
    .dot.is-today {
      background: var(--streak);
    }
    .dot.is-today {
      box-shadow: 0 0 0 3px var(--streak-muted);
    }
    .dot.is-pending {
      background: transparent;
      border: 2px dashed var(--border);
    }
  `,
  host: { role: 'img', 'aria-label': 'This week’s activity' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StreakWeek {
  readonly days = input.required<DayState[]>();
  readonly labels = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
}
