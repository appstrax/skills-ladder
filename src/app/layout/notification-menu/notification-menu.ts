import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';

import { AppNotification } from '../../core/models';
import { NotificationsStore } from '../../core/state/notifications.store';
import { SessionStore } from '../../core/state/session.store';
import { Icon } from '../../shared/components/icon/icon';

/** How often the bell asks the API for new notifications. */
export const NOTIFICATION_POLL_MS = 60_000;

@Component({
  selector: 'app-notification-menu',
  imports: [Icon],
  templateUrl: './notification-menu.html',
  styleUrl: './notification-menu.scss',
  host: {
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'open.set(false)',
    '[class.beside]': "placement() === 'beside'",
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationMenu {
  protected readonly session = inject(SessionStore);
  protected readonly server = inject(NotificationsStore);
  private readonly router = inject(Router);
  private readonly host = inject(ElementRef<HTMLElement>);

  /** Where the menu opens: under the bell, or beside it when the bell is low in a sidebar. */
  readonly placement = input<'below' | 'beside'>('below');
  readonly open = signal(false);

  /** Server notifications (newest first), then the built-in reminders. */
  readonly items = computed<AppNotification[]>(() => [
    ...this.server.notifications(),
    ...this.session.notifications(),
  ]);
  readonly unreadCount = computed(() => this.server.unreadCount() + this.session.unreadCount());

  constructor() {
    this.server.load();
    const timer = setInterval(() => this.server.load(), NOTIFICATION_POLL_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  toggle(): void {
    this.open.update((o) => !o);
    if (this.open()) this.server.load();
  }

  go(n: AppNotification): void {
    this.open.set(false);
    if (n.serverId) this.server.markRead(n.serverId);
    else this.session.markNotificationsRead();
    this.router.navigateByUrl(n.link);
  }

  markAllRead(): void {
    this.session.markNotificationsRead();
    this.server.markAllRead();
  }

  onDocumentClick(event: MouseEvent): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) {
      this.open.set(false);
    }
  }
}
