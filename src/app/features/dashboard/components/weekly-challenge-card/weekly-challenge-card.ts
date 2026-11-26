import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

@Component({
  selector: 'app-weekly-challenge-card',
  template: `
    <div class="row head">
      <span class="card-title">Weekly challenge: ship {{ target() }} lessons</span>
      <span class="caption ml-auto">Ends Sunday</span>
    </div>
    <div
      class="bars"
      role="img"
      [attr.aria-label]="done() + ' of ' + target() + ' lessons done'">
      @for (on of bars(); track $index) {
        <span [class.on]="on"></span>
      }
    </div>
    <span class="caption"
      >{{ done() }} of {{ target() }} done · {{ target() - done() }} more for +{{ reward() }} XP</span
    >
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .head {
      gap: 8px;
    }
    .bars {
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      gap: 6px;
    }
    .bars span {
      height: 8px;
      border-radius: var(--radius-full);
      background: var(--muted);
    }
    .bars span.on {
      background: var(--brand);
    }
  `,
  host: { class: 'card' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WeeklyChallengeCard {
  readonly done = input(3);
  readonly target = input(5);
  readonly reward = input(200);
  readonly bars = computed(() => Array.from({ length: this.target() }, (_, i) => i < this.done()));
}
