import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';

import type { ServerNotification } from '@shared/mentor-api';

import type { AppNotification } from '../models';
import { ApiClient } from '../services/api-client';

interface NotificationsState {
  items: ServerNotification[];
}

/** Which bell icon a server notification gets. */
function iconFor(kind: string): AppNotification['icon'] {
  return kind === 'question' || kind === 'answer' ? 'message' : 'people';
}

/** Notifications stored on the server (mentor requests, questions, answers, recommendations). */
export const NotificationsStore = signalStore(
  { providedIn: 'root' },
  withState<NotificationsState>({ items: [] }),
  withComputed((store) => ({
    notifications: computed<AppNotification[]>(() =>
      store.items().map((n) => ({
        id: `server-${n.id}`,
        serverId: n.id,
        icon: iconFor(n.kind),
        title: n.title,
        detail: n.detail,
        link: n.link,
        unread: n.unread,
      }))
    ),
    unreadCount: computed(() => store.items().filter((n) => n.unread).length),
  })),
  withMethods((store, api = inject(ApiClient)) => ({
    async load(): Promise<void> {
      const reply = await api.get<{ notifications: ServerNotification[] }>('/api/notifications');
      // Signed out or API down: keep what we have rather than flashing an empty menu.
      if (reply?.ok) patchState(store, { items: reply.body.notifications });
    },
    async markRead(id: number): Promise<void> {
      patchState(store, {
        items: store.items().map((n) => (n.id === id ? { ...n, unread: false } : n)),
      });
      await api.send('POST', `/api/notifications/${id}/read`);
    },
    async markAllRead(): Promise<void> {
      if (!store.items().some((n) => n.unread)) return;
      patchState(store, { items: store.items().map((n) => ({ ...n, unread: false })) });
      await api.send('POST', '/api/notifications/read-all');
    },
    reset(): void {
      patchState(store, { items: [] });
    },
  }))
);
