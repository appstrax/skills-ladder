import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { BestValueRow } from '../../models/feed.model';
import { priceLabel, pricePerXp } from '../../utils/feed-format.util';

@Component({
  selector: 'app-best-value-card',
  imports: [RouterLink],
  template: `
    <div class="row head">
      <span class="card-title">Best value right now</span>
      <span class="caption ml-auto">From team reviews</span>
    </div>
    @for (r of rows(); track r.course.id) {
      <div class="row item">
        <span
          class="rank"
          [class.is-top]="r.rank === 1"
          >{{ r.rank }}</span
        >
        <div class="stack info">
          <a
            routerLink="/courses"
            class="title"
            >{{ r.course.title }}</a
          >
          <span class="caption"
            >{{ price(r) }} · {{ perXp(r) }} · {{ r.reviews }} reviews</span
          >
        </div>
        <span class="stack score">
          <strong>{{ r.value.toFixed(1) }}</strong>
          <span class="caption">value</span>
        </span>
      </div>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .head {
      margin-bottom: 6px;
    }
    .item {
      gap: 12px;
      padding: 10px 0;
    }
    .item + .item {
      border-top: 1px solid var(--border);
    }
    .rank {
      width: 26px;
      height: 26px;
      flex: none;
      border-radius: var(--radius-full);
      display: grid;
      place-items: center;
      font-size: var(--text-xs);
      font-weight: var(--fw-heavy);
      background: var(--muted);
      color: var(--muted-foreground);
    }
    .rank.is-top {
      background: var(--brand);
      color: var(--brand-foreground);
    }
    .info {
      flex: 1;
      min-width: 0;
      gap: 2px;
    }
    .title {
      font-size: var(--text-base);
      font-weight: var(--fw-bold);
      color: var(--foreground);
    }
    .score {
      align-items: flex-end;
    }
    .score strong {
      font-size: var(--text-md);
      font-weight: var(--fw-heavy);
    }
  `,
  host: { class: 'card' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BestValueCard {
  readonly rows = input.required<BestValueRow[]>();

  price(r: BestValueRow): string {
    return priceLabel(r.course);
  }

  perXp(r: BestValueRow): string {
    return r.course.price ? pricePerXp(r.course) : 'free';
  }
}
