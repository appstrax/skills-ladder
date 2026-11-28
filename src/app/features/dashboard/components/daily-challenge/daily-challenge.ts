import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { SessionStore } from '../../../../core/state/session.store';
import { Icon } from '../../../../shared/components/icon/icon';
import { DAILY_CHALLENGE } from '../../../challenge/data/daily-challenge.data';

@Component({
  selector: 'app-daily-challenge',
  imports: [RouterLink, Icon],
  template: `
    <div class="head">
      <span class="label"
        ><app-icon
          name="target"
          [size]="16" />Daily challenge</span
      >
      <span class="resets">Resets in 6h 12m</span>
    </div>
    <p class="title">{{ challenge.title }}</p>
    <div class="row wrap chips">
      @if (session.dailyDone()) {
        <span class="pill pill--success">Completed today</span>
        <span class="pill pill--on-inverse">Streak kept</span>
      } @else {
        <span class="pill pill--on-inverse">{{ challenge.minutes }} min</span>
        <span class="pill pill--on-inverse">+{{ challenge.xp }} XP</span>
        <span class="pill pill--on-inverse">Keeps your streak</span>
      }
    </div>
    <a
      class="start"
      [class.btn-page]="!session.dailyDone()"
      [class.btn-page-secondary]="session.dailyDone()"
      routerLink="/challenge/daily">
      {{ session.dailyDone() ? 'Play again' : 'Start challenge' }}
    </a>
  `,
  styleUrl: './daily-challenge.scss',
  host: { class: 'inverse' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DailyChallenge {
  protected readonly session = inject(SessionStore);
  readonly challenge = DAILY_CHALLENGE;
}
