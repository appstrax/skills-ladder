import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MESSAGES } from '@shared/auth-rules';

import { SessionStore } from '../state/session.store';
import { AuthStore } from '../state/auth.store';
import { AuthService } from './auth.service';

const INPUT = {
  firstName: 'Jane',
  lastName: 'Doe',
  username: 'jane_d',
  email: 'jane@appstrax.tech',
  password: 'x7#Qm2!vLp9z',
};
const USER = {
  id: 7,
  firstName: 'Jane',
  lastName: 'Doe',
  username: 'jane_d',
  email: 'jane@appstrax.tech',
  role: 'employee' as const,
};

function reply(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('AuthService', () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  let service: AuthService;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    TestBed.configureTestingModule({});
    service = TestBed.inject(AuthService);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('gets a CSRF token first and sends it with the sign up request', async () => {
    fetchMock
      .mockResolvedValueOnce(reply(200, { token: 'csrf-token' }))
      .mockResolvedValueOnce(reply(201, { user: USER }));

    const result = await service.signup(INPUT);

    expect(result).toEqual({ ok: true, user: USER });
    const [csrfUrl] = fetchMock.mock.calls[0];
    expect(csrfUrl).toBe('/api/auth/csrf');
    const [signupUrl, init] = fetchMock.mock.calls[1];
    expect(signupUrl).toBe('/api/auth/signup');
    expect(init.method).toBe('POST');
    expect(init.headers['X-CSRF-Token']).toBe('csrf-token');
    expect(JSON.parse(init.body)).toEqual(INPUT);
  });

  it('maps a 400 to validation errors', async () => {
    fetchMock
      .mockResolvedValueOnce(reply(200, { token: 't' }))
      .mockResolvedValueOnce(reply(400, { errors: { email: 'Bad email' } }));
    expect(await service.signup(INPUT)).toEqual({
      ok: false,
      kind: 'validation',
      errors: { email: 'Bad email' },
    });
  });

  it('maps a 409 to duplicate', async () => {
    const errors = { email: 'That email is already registered. Try signing in.' };
    fetchMock
      .mockResolvedValueOnce(reply(200, { token: 't' }))
      .mockResolvedValueOnce(reply(409, { errors }));
    expect(await service.signup(INPUT)).toEqual({ ok: false, kind: 'duplicate', errors });
  });

  it('maps a 429 to rate-limited', async () => {
    fetchMock
      .mockResolvedValueOnce(reply(200, { token: 't' }))
      .mockResolvedValueOnce(reply(429, { errors: { form: 'Slow down' } }));
    expect(await service.signup(INPUT)).toEqual({
      ok: false,
      kind: 'rate-limited',
      errors: { form: 'Slow down' },
    });
  });

  it('maps a failed request to a network error', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    const result = await service.signup(INPUT);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.kind).toBe('network');
  });

  it('maps an unexpected server error to a network-style failure, never a crash', async () => {
    fetchMock
      .mockResolvedValueOnce(reply(200, { token: 't' }))
      .mockResolvedValueOnce(new Response('<html>Bad gateway</html>', { status: 502 }));
    const result = await service.signup(INPUT);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.kind).toBe('network');
  });

  it('tells an expired session from an unreachable API', async () => {
    fetchMock.mockResolvedValueOnce(reply(200, { user: USER }));
    expect(await service.checkSession()).toEqual(USER);
    fetchMock.mockResolvedValueOnce(reply(401, { errors: { form: 'Not signed in' } }));
    expect(await service.checkSession()).toBe('expired');
    fetchMock.mockResolvedValueOnce(reply(502, {}));
    expect(await service.checkSession()).toBe('unreachable');
    fetchMock.mockRejectedValueOnce(new Error('offline'));
    expect(await service.checkSession()).toBe('unreachable');
  });
});

describe('AuthStore', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    TestBed.configureTestingModule({});
  });

  afterEach(() => vi.unstubAllGlobals());

  it('shows the signed-in name through the session store', async () => {
    const session = TestBed.inject(SessionStore);
    const auth = TestBed.inject(AuthStore);
    expect(session.fullName()).toBe('Jane Doe'); // placeholder user
    fetchMock.mockResolvedValueOnce(reply(200, { token: 't' })).mockResolvedValueOnce(
      reply(201, {
        user: {
          id: 9,
          firstName: 'Siobhán',
          lastName: "O'Brien",
          username: 'siobhan',
          email: 'so@appstrax.tech',
        },
      })
    );

    await auth.signup(INPUT);

    expect(auth.user()?.id).toBe(9);
    expect(session.fullName()).toBe("Siobhán O'Brien");
    expect(session.user().initials).toBe('SO');
  });
});

describe('AuthService login and logout', () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  let service: AuthService;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    TestBed.configureTestingModule({});
    service = TestBed.inject(AuthService);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('logs in with a CSRF token', async () => {
    fetchMock
      .mockResolvedValueOnce(reply(200, { token: 't' }))
      .mockResolvedValueOnce(reply(200, { user: USER }));
    expect(await service.login('jane@appstrax.tech', 'pw')).toEqual({ ok: true, user: USER });
    const [url, init] = fetchMock.mock.calls[1];
    expect(url).toBe('/api/auth/login');
    expect(init.headers['X-CSRF-Token']).toBe('t');
  });

  it('reports wrong credentials', async () => {
    fetchMock
      .mockResolvedValueOnce(reply(200, { token: 't' }))
      .mockResolvedValueOnce(reply(401, { errors: { form: 'Email or password is incorrect.' } }));
    expect(await service.login('a@appstrax.tech', 'x')).toEqual({
      ok: false,
      error: 'Email or password is incorrect.',
    });
  });

  it('passes on the rate limit message, and uses a generic one for server or network failures', async () => {
    fetchMock
      .mockResolvedValueOnce(reply(200, { token: 't' }))
      .mockResolvedValueOnce(reply(429, { errors: { form: 'Slow down.' } }));
    expect(await service.login('a@appstrax.tech', 'x')).toEqual({ ok: false, error: 'Slow down.' });

    fetchMock
      .mockResolvedValueOnce(reply(200, { token: 't' }))
      .mockResolvedValueOnce(reply(500, { errors: { form: 'stack trace here' } }));
    expect(await service.login('a@appstrax.tech', 'x')).toEqual({
      ok: false,
      error: MESSAGES.generic,
    });

    fetchMock.mockRejectedValue(new Error('offline'));
    expect(await service.login('a@appstrax.tech', 'x')).toEqual({
      ok: false,
      error: MESSAGES.generic,
    });
  });

  it('logs out', async () => {
    fetchMock
      .mockResolvedValueOnce(reply(200, { token: 't' }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    expect(await service.logout()).toBe(true);
    expect(fetchMock.mock.calls[1][0]).toBe('/api/auth/logout');
  });
});
