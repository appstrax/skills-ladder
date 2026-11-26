import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { Icon } from '../../../../shared/components/icon/icon';
import { ToastService } from '../../../../shared/components/toast/toast.service';

@Component({
  selector: 'app-daily-challenge',
  imports: [Icon],
  template: `
    <div class="head">
      <span class="label"
        ><app-icon
          name="target"
          [size]="16" />Daily challenge</span
      >
      <span class="resets">Resets in 6h 12m</span>
    </div>
    <p class="title">Fix a failing build pipeline before it blocks the team</p>
    <div class="row wrap chips">
      <span class="pill pill--on-inverse">15 min</span>
      <span class="pill pill--on-inverse">+50 XP</span>
      <span class="pill pill--on-inverse">Keeps your streak</span>
    </div>
    <button
      type="button"
      class="btn-page start"
      (click)="start()">
      Start challenge
    </button>
  `,
  styleUrl: './daily-challenge.scss',
  host: { class: 'inverse' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DailyChallenge {
  private readonly toast = inject(ToastService);

  start(): void {
    // Placeholder until the challenge player exists.
    this.toast.show('Challenge player coming soon', 'info');
  }
}
