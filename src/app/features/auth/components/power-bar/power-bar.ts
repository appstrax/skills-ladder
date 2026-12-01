import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

const LABELS = ['', 'LOW', 'OK', 'GOOD', 'MAX'];

/** Arcade-style password "power bar". Display only; the real rules live in `validatePassword`. */
@Component({
  selector: 'app-power-bar',
  template: `
    <div
      class="bar"
      role="meter"
      aria-label="Password strength"
      aria-valuemin="0"
      aria-valuemax="4"
      [attr.aria-valuenow]="score()"
      [attr.aria-valuetext]="label() || 'Empty'">
      @for (n of segments; track n) {
        <span
          class="seg"
          [class.on]="n < score()"
          [attr.data-level]="score()"></span>
      }
    </div>
    <span
      class="label"
      aria-hidden="true"
      >SCORE {{ points() }}</span
    >
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .bar {
      display: flex;
      flex: 1;
      gap: 4px;
    }
    .seg {
      flex: 1;
      height: 10px;
      background: var(--muted);
      border: 2px solid var(--px-ink, var(--border));
    }
    .seg.on {
      background: var(--px-girder, var(--destructive));
    }
    .seg.on[data-level='2'] {
      background: var(--tier-3-accent, orange);
    }
    .seg.on[data-level='3'] {
      background: var(--px-coin, gold);
    }
    .seg.on[data-level='4'] {
      background: var(--tier-1-accent, green);
    }
    @media (prefers-reduced-motion: no-preference) {
      .seg {
        transition: background-color 150ms steps(3, end);
      }
    }
    .label {
      min-width: 10ch;
      font-family: var(--font-display);
      font-size: 10px;
      text-align: right;
      color: var(--muted-foreground);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PowerBar {
  readonly password = input('');
  readonly segments = [0, 1, 2, 3];

  readonly score = computed(() => {
    const p = this.password();
    if (p.length === 0) return 0;
    const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((re) => re.test(p)).length;
    const points = [p.length >= 8, p.length >= 12, p.length >= 16 || classes >= 3, p.length >= 20];
    return Math.max(1, points.filter(Boolean).length);
  });

  readonly label = computed(() => LABELS[this.score()]);

  /** Arcade points shown beside the bar: 250 per level. Cosmetic only. */
  readonly points = computed(() => this.score() * 250);
}
