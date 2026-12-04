import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Mentor, MyMentors } from '@shared/mentor-api';

import { AuthStore } from '../../../core/state/auth.store';
import { ToastService } from '../../../shared/components/toast/toast.service';
import { MentorsStore } from './mentors.store';

const JOHAN: Mentor = {
  id: 2,
  profileId: 10,
  firstName: 'Johan',
  lastName: 'Pretorius',
  initials: 'JP',
  kind: 'path',
  area: 'platform-engineering',
  bio: 'Pairs on CI pipelines.',
  mentees: 1,
  answered: 0,
};
const LERATO: Mentor = {
  ...JOHAN,
  id: 3,
  profileId: 11,
  firstName: 'Lerato',
  kind: 'topic',
  area: 'Kubernetes',
};

const USER = { id: 1, firstName: 'Rowan', lastName: 'S', username: 'rowan', email: 'r@a.tech' };

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** A fake API: GETs answer from `state`, writes are recorded and answered with `writeStatus`. */
function fakeApi(state: { mine: MyMentors }, writeStatus = 201) {
  const writes: { method: string; url: string; body: unknown }[] = [];
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    if (url === '/api/auth/csrf') return json(200, { token: 't' });
    if (url === '/api/auth/login') return json(200, { user: USER });
    if (url === '/api/auth/logout') return new Response(null, { status: 204 });
    if (method !== 'GET') {
      writes.push({ method, url, body: init?.body ? JSON.parse(String(init.body)) : null });
      return writeStatus < 300
        ? json(writeStatus, { id: 1 })
        : json(writeStatus, { errors: { form: 'You can have up to 3 topic mentors.' } });
    }
    if (url === '/api/mentors') return json(200, { mentors: [JOHAN, LERATO] });
    if (url === '/api/mentors/mine') return json(200, state.mine);
    if (url === '/api/mentors/builds') return json(200, { builds: [] });
    if (url === '/api/mentors/inbox') return json(200, { requests: [], questions: [], asked: [] });
    if (url === '/api/auth/me') return json(401, {});
    return json(404, {});
  });
  vi.stubGlobal('fetch', fetchMock);
  return { writes, fetchMock };
}

describe('MentorsStore', () => {
  const empty = (): { mine: MyMentors } => ({
    mine: { choices: [], profiles: [], recommendations: [] },
  });

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
  });
  afterEach(() => vi.unstubAllGlobals());

  it('loads mentors and filters by kind', async () => {
    fakeApi(empty());
    const store = TestBed.inject(MentorsStore);
    await store.load();

    expect(store.loaded()).toBe(true);
    expect(store.counts()).toEqual({ all: 2, path: 1, topic: 1 });
    store.setFilter('topic');
    expect(store.cards().map((c) => c.mentor.firstName)).toEqual(['Lerato']);
  });

  it('shows a load error when the API is down', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new Error('offline')))
    );
    const store = TestBed.inject(MentorsStore);
    await store.load();
    expect(store.loadError()).toBe(true);
  });

  it('choosing a topic mentor posts the profile id, toasts and reloads the saved choice', async () => {
    const state = empty();
    const { writes } = fakeApi(state);
    const toast = TestBed.inject(ToastService);
    const store = TestBed.inject(MentorsStore);
    await store.load();

    // The server now has the choice.
    state.mine = {
      ...state.mine,
      choices: [{ id: 5, kind: 'topic', status: 'pending', mentor: LERATO }],
    };
    const res = await store.choose(LERATO);

    expect(res.ok).toBe(true);
    expect(writes).toEqual([
      { method: 'POST', url: '/api/mentors/choices', body: { mentorProfileId: 11, pathId: null } },
    ]);
    expect(store.topicChoices().map((c) => c.mentor.firstName)).toEqual(['Lerato']);
    expect(toast.toasts()[0].message).toBe('Lerato added as your Kubernetes mentor.');
  });

  it('hands API errors back to the caller and shows them, never a success toast', async () => {
    fakeApi(empty(), 409);
    const toast = TestBed.inject(ToastService);
    const store = TestBed.inject(MentorsStore);
    await store.load();

    const res = await store.choose(LERATO);
    expect(res).toEqual({ ok: false, errors: { form: 'You can have up to 3 topic mentors.' } });
    expect(toast.toasts().map((t) => [t.variant, t.message])).toEqual([
      ['info', 'You can have up to 3 topic mentors.'],
    ]);
  });

  it('leaves errors to the form for actions that show them inline', async () => {
    fakeApi(empty(), 400);
    const toast = TestBed.inject(ToastService);
    const store = TestBed.inject(MentorsStore);

    const res = await store.recommend(
      { toUserId: 3, kind: 'topic', area: 'Kubernetes', note: '' },
      LERATO
    );
    expect(res.ok).toBe(false);
    expect(toast.toasts()).toEqual([]);
  });

  it('ignores a load that finishes after a reset, so the next user never sees it', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const { fetchMock } = fakeApi(empty());
    const real = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      await gate;
      return real(url, init);
    });
    const store = TestBed.inject(MentorsStore);

    const loading = store.load();
    store.reset();
    release();
    await loading;
    expect(store.mentors()).toEqual([]);
    expect(store.loaded()).toBe(false);
  });

  it('sends questions with the build id and no subject', async () => {
    const { writes } = fakeApi(empty());
    const store = TestBed.inject(MentorsStore);
    await store.ask(
      { toUserId: 2, buildId: 9, subject: null, body: 'How did you test it?' },
      JOHAN
    );
    expect(writes[0]).toEqual({
      method: 'POST',
      url: '/api/mentors/questions',
      body: { toUserId: 2, buildId: 9, subject: null, body: 'How did you test it?' },
    });
  });

  it('empties itself when the user signs out, so the next account starts clean', async () => {
    fakeApi(empty());
    const auth = TestBed.inject(AuthStore);
    const store = TestBed.inject(MentorsStore);
    await auth.login('r@a.tech', 'pw');
    await store.load();
    TestBed.tick();
    expect(store.mentors().length).toBe(2);

    await auth.logout();
    TestBed.tick();
    expect(store.mentors()).toEqual([]);
    expect(store.loaded()).toBe(false);
  });
});
