import { ChangeDetectionStrategy, Component } from '@angular/core';

import { TIERS } from '../../../../core/utils/tier.util';

@Component({
  selector: 'app-difficulty-scale',
  template: `
    <div class="row wrap head">
      <span class="card-title">Difficulty scale</span>
      <span class="muted note">Each tier covers two weight points</span>
    </div>
    <div class="scale">
      @for (t of tiers; track t.level) {
        <div
          class="stack tier"
          [class]="'tier-' + t.level">
          <span class="bar"></span>
          <div class="row wrap label">
            <span class="name">{{ t.name }}</span>
            <span class="range tabular">{{ t.range }}</span>
          </div>
        </div>
      }
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 16px;
      padding: 24px;
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: var(--radius-2xl);
    }
    .head {
      justify-content: space-between;
      gap: 8px;
    }
    .note {
      font-size: var(--text-sm);
    }
    .scale {
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      gap: 8px;
    }
    .tier {
      gap: 8px;
    }
    .bar {
      height: 14px;
      border-radius: var(--radius-full);
      background: var(--t-accent);
    }
    .label {
      justify-content: space-between;
      gap: 4px;
    }
    .name {
      font-size: var(--text-sm);
      font-weight: var(--fw-bold);
      color: var(--t-label);
    }
    .range {
      font-size: var(--text-xs);
      font-weight: var(--fw-semibold);
      color: var(--muted-foreground);
    }
  `,
  host: { 'aria-label': 'Difficulty scale', role: 'region' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DifficultyScale {
  readonly tiers = TIERS;
}
