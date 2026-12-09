import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';

import type { ServerNotification } from '@shared/mentor-api';

import type { AppNotification } from '../models';
import { ApiClient } from '../services/api-client';

interface NotificationsState {
  items: ServerNotification[];
}

/** Mentor notifications that are about people; the rest (questions, decisions) are messages. */
const PEOPLE_KINDS = new Set([
  'mentor_request',
  'mentor_response',
  'recommendation',
  'mentor_joined',
]);

/** Which bell icon a server notification gets. */
function iconFor(kind: string): AppNotification['icon'] {
  return PEOPLE_KINDS.has(kind) ? 'people' : 'message';
}

/**
 * The account's notifications, stored on the server: mentor requests, questions, answers and
 * recommendations, and admin decisions on the learner's requests, completions and onboarding.
 */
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
  withMethods((store, api = inject(ApiClient)) => {
    // Bumped by reset(): a poll that started before a sign-out must not bring its items back.
    let generation = 0;
    // Reads the server may not have saved yet. Every load applies them on top, so a poll that
    // races a click can't flip a notification back to unread.
    const pendingRead = new Set<number>();
    let pendingAll = 0;
    const withReads = (items: ServerNotification[]) =>
      items.map((n) => (pendingAll || pendingRead.has(n.id) ? { ...n, unread: false } : n));

    return {
      async load(): Promise<void> {
        const started = generation;
        const reply = await api.get<{ notifications: ServerNotification[] }>('/api/notifications');
        if (started !== generation) return;
        // Signed out or API down: keep what we have rather than flashing an empty menu.
        if (reply?.ok) patchState(store, { items: withReads(reply.body.notifications ?? []) });
      },
      async markRead(id: number): Promise<void> {
        const before = generation;
        pendingRead.add(id);
        patchState(store, { items: withReads(store.items()) });
        try {
          await api.send('POST', `/api/notifications/${id}/read`);
        } finally {
          pendingRead.delete(id);
          // A poll still in flight may have been answered before the read was saved; let the
          // next one decide. Not after a sign-out, though: the new account's first load stands.
          if (generation === before) generation++;
        }
      },
      async markAllRead(): Promise<void> {
        if (!store.items().some((n) => n.unread)) return;
        const before = generation;
        pendingAll++;
        patchState(store, { items: withReads(store.items()) });
        try {
          await api.send('POST', '/api/notifications/read-all');
        } finally {
          pendingAll--;
          if (generation === before) generation++;
        }
      },
      reset(): void {
        generation++;
        pendingRead.clear();
        pendingAll = 0;
        patchState(store, { items: [] });
      },
    };
  })
);
