import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { SessionStore } from '../../../../core/state/session.store';
import { endOfWeek, startOfWeek, toIsoDate } from '../../../../core/utils/date.util';
import { Icon } from '../../../../shared/components/icon/icon';
import { WEEKLY_CHALLENGE } from '../../../challenge/data/weekly-challenge.data';

@Component({
  selector: 'app-weekly-challenge',
  imports: [RouterLink, Icon],
  template: `
    <div class="head">
      <span class="label"
        ><app-icon
          name="target"
          [size]="16" />Weekly challenge</span
      >
      <span class="resets">Resets in {{ resetsIn() }}</span>
    </div>
    <p class="title">{{ challenge.title }}</p>
    <div class="row wrap chips">
      @if (weeklyDone()) {
        <span class="pill pill--success">Completed this week</span>
      } @else {
        <span class="pill pill--on-inverse">{{ challenge.minutes }} min</span>
        <span class="pill pill--on-inverse">+{{ challenge.xp }} XP</span>
      }
    </div>
    <a
      class="start"
      [class.btn-page]="!weeklyDone()"
      [class.btn-page-secondary]="weeklyDone()"
      routerLink="/challenge/weekly">
      {{ weeklyDone() ? 'Play again' : 'Start challenge' }}
    </a>
  `,
  styleUrl: './weekly-challenge.scss',
  host: { class: 'inverse' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WeeklyChallenge {
  protected readonly session = inject(SessionStore);
  protected readonly challenge = WEEKLY_CHALLENGE;

  private readonly now = signal(new Date());

  /** Whether this week's challenge is done. Follows the clock, so it resets on Monday. */
  protected readonly weeklyDone = computed(
    () => this.session.weeklyDoneOn() === toIsoDate(startOfWeek(this.now()))
  );

  /** Time left until the week ends (Monday 00:00), for example "3d 6h". Updates every minute. */
  protected readonly resetsIn = computed(() => {
    const now = this.now();
    const hours = Math.floor((endOfWeek(now).getTime() - now.getTime()) / 3600000);
    return hours < 1 ? 'less than 1h' : `${Math.floor(hours / 24)}d ${hours % 24}h`;
  });

  constructor() {
    const tick = setInterval(() => this.now.set(new Date()), 60_000);
    inject(DestroyRef).onDestroy(() => clearInterval(tick));
  }
}
