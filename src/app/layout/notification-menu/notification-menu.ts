import { ChangeDetectionStrategy, Component, ElementRef, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';

import { AppNotification } from '../../core/models';
import { SessionStore } from '../../core/state/session.store';
import { Icon } from '../../shared/components/icon/icon';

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
  private readonly router = inject(Router);
  private readonly host = inject(ElementRef<HTMLElement>);

  /** Where the menu opens: under the bell, or beside it when the bell is low in a sidebar. */
  readonly placement = input<'below' | 'beside'>('below');
  readonly open = signal(false);

  toggle(): void {
    this.open.update((o) => !o);
  }

  go(n: AppNotification): void {
    this.open.set(false);
    this.session.markNotificationsRead();
    this.router.navigateByUrl(n.link);
  }

  onDocumentClick(event: MouseEvent): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) {
      this.open.set(false);
    }
  }
}
