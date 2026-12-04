import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { NotificationsStore } from './notifications.store';

const ITEMS = [
  {
    id: 2,
    kind: 'question',
    title: 'Rowan asked about X',
    detail: 'How?',
    link: '/mentors?tab=inbox',
    unread: true,
    createdAt: '',
  },
  {
    id: 1,
    kind: 'mentor_request',
    title: 'Rowan picked you',
    detail: '',
    link: '/mentors?tab=inbox',
    unread: true,
    createdAt: '',
  },
];

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('NotificationsStore', () => {
  let calls: { method: string; url: string }[];

  beforeEach(() => {
    calls = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push({ method: init?.method ?? 'GET', url });
        if (url === '/api/auth/csrf') return json(200, { token: 't' });
        if (url === '/api/notifications') return json(200, { notifications: ITEMS });
        return new Response(null, { status: 204 });
      })
    );
    TestBed.configureTestingModule({});
  });
  afterEach(() => vi.unstubAllGlobals());

  it('maps server notifications for the bell, with icons by kind', async () => {
    const store = TestBed.inject(NotificationsStore);
    await store.load();
    expect(store.unreadCount()).toBe(2);
    expect(store.notifications().map((n) => [n.serverId, n.icon])).toEqual([
      [2, 'message'],
      [1, 'people'],
    ]);
  });

  it('marks one read on the server and locally', async () => {
    const store = TestBed.inject(NotificationsStore);
    await store.load();
    await store.markRead(2);
    expect(store.unreadCount()).toBe(1);
    expect(calls).toContainEqual({ method: 'POST', url: '/api/notifications/2/read' });
  });

  it('marks all read, and keeps the list when signed out', async () => {
    const store = TestBed.inject(NotificationsStore);
    await store.load();
    await store.markAllRead();
    expect(store.unreadCount()).toBe(0);
    expect(calls).toContainEqual({ method: 'POST', url: '/api/notifications/read-all' });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(401, {}))
    );
    await store.load();
    expect(store.notifications().length).toBe(2);
  });

  it('drops a poll that was still running when the user signed out', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        await gate;
        return json(200, { notifications: ITEMS });
      })
    );
    const store = TestBed.inject(NotificationsStore);
    const polling = store.load();
    store.reset();
    release();
    await polling;
    expect(store.notifications()).toEqual([]);
  });

  it('keeps a notification read even if an older poll lands after the click', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const store = TestBed.inject(NotificationsStore);
    await store.load();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url === '/api/notifications') {
          await gate;
          return json(200, { notifications: ITEMS });
        }
        if (url === '/api/auth/csrf') return json(200, { token: 't' });
        return new Response(null, { status: 204 });
      })
    );
    const polling = store.load();
    await store.markRead(2);
    release();
    await polling;
    expect(store.unreadCount()).toBe(1);
  });

  it('keeps a notification read when a poll starts after the click but answers first', async () => {
    const store = TestBed.inject(NotificationsStore);
    await store.load();
    let release!: () => void;
    const slowPost = new Promise<void>((resolve) => (release = resolve));
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url === '/api/auth/csrf') return json(200, { token: 't' });
        if (init?.method === 'POST') {
          await slowPost;
          return new Response(null, { status: 204 });
        }
        return json(200, { notifications: ITEMS });
      })
    );
    const marking = store.markAllRead();
    await store.load();
    expect(store.unreadCount()).toBe(0);
    release();
    await marking;
  });
});
