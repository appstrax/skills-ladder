import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, describe, it, mock } from 'node:test';

import request from 'supertest';

import { config } from './config';
import { pool, query } from './db';
import { migrate } from './migrate';
import { buildApp } from './app';
import { hashPassword, verifyAgainstDummy, verifyPassword } from './passwords';

const ORIGIN = config.publicOrigin;
const PASSWORD = 'x7#Qm2!vLp9z';
const HIGH = { signupLimit: 1000, signupEmailLimit: 1000, loginLimit: 1000, globalLimit: 10_000 };

function body(over: Record<string, unknown> = {}) {
  return {
    firstName: 'Jane',
    lastName: 'Doe',
    username: 'jane_d',
    email: 'jane@appstrax.tech',
    password: PASSWORD,
    ...over,
  };
}

/** A browser-like client: keeps cookies, fetches a CSRF token, and sends the Origin header. */
async function client(app = buildApp({ ...HIGH })) {
  const agent = request.agent(app);
  const { body: csrf } = await agent.get('/api/auth/csrf');
  const post = (url: string, data?: unknown, token: string | null = csrf.token) => {
    let r = agent.post(url).set('Origin', ORIGIN);
    if (token) r = r.set('X-CSRF-Token', token);
    return r.send(data as object);
  };
  return { agent, post, token: csrf.token as string };
}

const cookieHeader = (res: request.Response) =>
  (res.headers['set-cookie'] as unknown as string[]) ?? [];
const sessionCookie = (res: request.Response) =>
  cookieHeader(res).find((c) => c.startsWith('sid='));

describe('auth API', () => {
  before(async () => {
    assert.match(config.db.name, /_test$/);
    await migrate();
  });

  beforeEach(async () => {
    await query('DELETE FROM sessions');
    await query('DELETE FROM users');
  });

  after(async () => {
    await pool.end();
  });

  describe('signup', () => {
    it('creates the account, starts a session and never echoes the password or hash', async () => {
      const logs: string[] = [];
      const spy = mock.method(console, 'log', (...a: unknown[]) => logs.push(a.join(' ')));
      const spyErr = mock.method(console, 'error', (...a: unknown[]) => logs.push(a.join(' ')));
      try {
        const { post, agent } = await client(buildApp({ ...HIGH, log: true }));
        const res = await post('/api/auth/signup', body({ email: ' Jane@Appstrax.Tech ' }));

        assert.equal(res.status, 201);
        assert.deepEqual(res.body.user, {
          id: res.body.user.id,
          firstName: 'Jane',
          lastName: 'Doe',
          username: 'jane_d',
          email: 'jane@appstrax.tech',
          role: 'employee',
        });
        const raw = JSON.stringify(res.body);
        assert.ok(!raw.includes(PASSWORD) && !raw.includes('argon2'));

        const cookie = sessionCookie(res);
        assert.ok(cookie, 'session cookie set');
        assert.match(cookie, /HttpOnly/i);
        assert.match(cookie, /SameSite=Strict/i);

        const me = await agent.get('/api/auth/me');
        assert.equal(me.status, 200);
        assert.equal(me.body.user.email, 'jane@appstrax.tech');

        const [row] = await query<{ password_hash: string }>('SELECT password_hash FROM users');
        assert.match(row.password_hash, /^\$argon2id\$/);
        const logged = logs.join('\n');
        assert.ok(
          !logged.includes(PASSWORD) &&
            !logged.includes('jane@appstrax.tech') &&
            !logged.includes(row.password_hash)
        );
      } finally {
        spy.mock.restore();
        spyErr.mock.restore();
      }
    });

    it('rejects bad input with the failing field named', async () => {
      const { post } = await client();
      const cases: [Record<string, unknown>, string][] = [
        [{ email: 'jane@gmail.com' }, 'email'],
        [{ email: 'jane@appstrax.tech.evil.com' }, 'email'],
        [{ password: 'short' }, 'password'],
        [{ password: 'password1234' }, 'password'],
        [{ firstName: '<script>alert(1)</script>' }, 'firstName'],
        [{ lastName: '' }, 'lastName'],
        [{ username: 'a b' }, 'username'],
        [{ username: 'ab' }, 'username'],
      ];
      for (const [over, field] of cases) {
        const res = await post('/api/auth/signup', body(over));
        assert.equal(res.status, 400, JSON.stringify(over));
        assert.ok(res.body.errors[field], `${field} error for ${JSON.stringify(over)}`);
      }
      const res = await post('/api/auth/signup', {});
      assert.equal(res.status, 400);
      assert.deepEqual(Object.keys(res.body.errors).sort(), [
        'email',
        'firstName',
        'lastName',
        'password',
        'username',
      ]);
    });

    it('answers a duplicate email with the 409 message', async () => {
      const { post } = await client();
      assert.equal((await post('/api/auth/signup', body())).status, 201);
      const res = await post('/api/auth/signup', body({ email: 'JANE@appstrax.tech' }));
      assert.equal(res.status, 409);
      assert.deepEqual(res.body, {
        errors: { email: 'That email is already registered. Try signing in.' },
      });
    });

    it('answers a taken username (any letter case) with the 409 message', async () => {
      const { post } = await client();
      assert.equal((await post('/api/auth/signup', body())).status, 201);
      const res = await post(
        '/api/auth/signup',
        body({ email: 'other@appstrax.tech', username: 'JANE_D' })
      );
      assert.equal(res.status, 409);
      assert.deepEqual(res.body, {
        errors: { username: 'That username is taken. Try another.' },
      });
    });

    it('lets one of two simultaneous identical signups win and never returns a 500', async () => {
      const { post } = await client();
      const results = await Promise.all([
        post('/api/auth/signup', body()),
        post('/api/auth/signup', body()),
      ]);
      assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
      assert.equal((await query('SELECT id FROM users')).length, 1);
    });

    it('turns away a 10,000 character password without hashing it', async () => {
      const hash = mock.fn(hashPassword);
      const { post } = await client(buildApp({ ...HIGH, deps: { hashPassword: hash } }));
      const started = Date.now();
      const res = await post('/api/auth/signup', body({ password: 'a'.repeat(10_000) }));
      assert.equal(res.status, 400);
      assert.equal(hash.mock.callCount(), 0);

      const huge = await post('/api/auth/signup', body({ password: 'a'.repeat(20_000) }));
      assert.equal(huge.status, 413);
      assert.equal(hash.mock.callCount(), 0);

      const res2 = await post('/api/auth/signup', body({ password: 'a'.repeat(200) }));
      assert.equal(res2.status, 400);
      assert.equal(hash.mock.callCount(), 0);
      assert.ok(Date.now() - started < 2000);
    });

    it('rejects non-string fields and malformed JSON', async () => {
      const { post, agent } = await client();
      const res = await post(
        '/api/auth/signup',
        body({ password: 12345678901234, firstName: { a: 1 } })
      );
      assert.equal(res.status, 400);
      const bad = await agent
        .post('/api/auth/signup')
        .set('Origin', ORIGIN)
        .set('Content-Type', 'application/json')
        .send('{"firstName": ');
      assert.equal(bad.status, 400);
    });

    it('treats injection strings as plain bad input', async () => {
      const { post } = await client();
      const res = await post(
        '/api/auth/signup',
        body({ email: "' OR 1=1 --@appstrax.tech", firstName: "Robert'); DROP TABLE users;--" })
      );
      assert.equal(res.status, 400);
      assert.deepEqual(await query('SELECT id FROM users'), []);
      assert.equal(
        (
          await query(
            'SELECT table_name FROM information_schema.tables WHERE table_schema = ? AND table_name = ?',
            [config.db.name, 'users']
          )
        ).length,
        1
      );
    });

    it('limits signups per IP (the sixth in a window gets 429)', async () => {
      const { post } = await client(buildApp({ ...HIGH, signupLimit: 5 }));
      for (let i = 1; i <= 5; i++) {
        const res = await post(
          '/api/auth/signup',
          body({ email: `user${i}@appstrax.tech`, username: `user_${i}` })
        );
        assert.equal(res.status, 201, `signup ${i}`);
      }
      const res = await post(
        '/api/auth/signup',
        body({ email: 'user6@appstrax.tech', username: 'user_6' })
      );
      assert.equal(res.status, 429);
      assert.ok(res.body.errors.form);
    });
  });

  describe('CSRF and origin', () => {
    it('refuses a missing or wrong token', async () => {
      const { post } = await client();
      assert.equal((await post('/api/auth/signup', body(), null)).status, 403);
      assert.equal((await post('/api/auth/signup', body(), 'not-the-token')).status, 403);
    });

    it('refuses a foreign or missing Origin', async () => {
      const { agent, token } = await client();
      const foreign = await agent
        .post('/api/auth/signup')
        .set('Origin', 'https://evil.example')
        .set('X-CSRF-Token', token)
        .send(body());
      assert.equal(foreign.status, 403);
      const none = await agent.post('/api/auth/signup').set('X-CSRF-Token', token).send(body());
      assert.equal(none.status, 403);
      assert.deepEqual(await query('SELECT id FROM users'), []);
    });

    // The browser fetches a token before every change. Two changes sent at once each fetch one;
    // the first change must still be accepted once the second fetch has answered.
    it('keeps a browser’s token when it asks for one again', async () => {
      const { agent, post, token } = await client();
      const again = (await agent.get('/api/auth/csrf')).body.token;
      assert.equal(again, token);
      assert.equal((await post('/api/auth/signup', body(), token)).status, 201);
    });

    it('gives a browser without a token a new one', async () => {
      const first = await client();
      const second = await client();
      assert.notEqual(first.token, second.token);
    });
  });

  describe('login, me and logout', () => {
    async function registered() {
      const c = await client();
      await c.post('/api/auth/signup', body());
      await c.post('/api/auth/logout');
      return c;
    }

    it('logs in with the right credentials', async () => {
      const c = await registered();
      const res = await c.post('/api/auth/login', {
        email: 'Jane@appstrax.tech',
        password: PASSWORD,
      });
      assert.equal(res.status, 200);
      assert.equal(res.body.user.email, 'jane@appstrax.tech');
      assert.ok(sessionCookie(res));
      assert.equal((await c.agent.get('/api/auth/me')).status, 200);
    });

    it('gives the same generic 401 for a wrong password and an unknown email', async () => {
      const verify = mock.fn(verifyPassword);
      const dummy = mock.fn(verifyAgainstDummy);
      const c = await client(
        buildApp({ ...HIGH, deps: { verifyPassword: verify, verifyAgainstDummy: dummy } })
      );
      await c.post('/api/auth/signup', body());

      const wrong = await c.post('/api/auth/login', {
        email: 'jane@appstrax.tech',
        password: 'wrong password!!',
      });
      const unknown = await c.post('/api/auth/login', {
        email: 'nobody@appstrax.tech',
        password: 'wrong password!!',
      });
      assert.equal(wrong.status, 401);
      assert.equal(unknown.status, 401);
      assert.deepEqual(wrong.body, unknown.body);
      assert.equal(verify.mock.callCount(), 1, 'real check for the known email');
      assert.equal(dummy.mock.callCount(), 1, 'dummy hash for the unknown email');
    });

    it('rotates the session on login so the old token stops working', async () => {
      const c = await registered();
      const first = await c.post('/api/auth/login', {
        email: 'jane@appstrax.tech',
        password: PASSWORD,
      });
      const oldCookie = sessionCookie(first)!.split(';')[0];
      const second = await c
        .post('/api/auth/login', { email: 'jane@appstrax.tech', password: PASSWORD })
        .set('Cookie', oldCookie);
      assert.equal(second.status, 200);
      const stale = await request(buildApp({ ...HIGH }))
        .get('/api/auth/me')
        .set('Cookie', oldCookie);
      assert.equal(stale.status, 401);
    });

    it('logout ends the session', async () => {
      const c = await client();
      await c.post('/api/auth/signup', body());
      assert.equal((await c.agent.get('/api/auth/me')).status, 200);
      const out = await c.post('/api/auth/logout');
      assert.equal(out.status, 204);
      assert.equal((await c.agent.get('/api/auth/me')).status, 401);
      assert.deepEqual(await query('SELECT id FROM sessions'), []);
    });

    it('answers me with 401 when nobody is signed in', async () => {
      const { agent } = await client();
      assert.equal((await agent.get('/api/auth/me')).status, 401);
    });

    it('rate limits login attempts', async () => {
      const c = await client(buildApp({ ...HIGH, loginLimit: 3 }));
      for (let i = 0; i < 3; i++) {
        assert.equal(
          (
            await c.post('/api/auth/login', {
              email: 'a@appstrax.tech',
              password: 'wrong password!!',
            })
          ).status,
          401
        );
      }
      assert.equal(
        (
          await c.post('/api/auth/login', {
            email: 'a@appstrax.tech',
            password: 'wrong password!!',
          })
        ).status,
        429
      );
    });
  });

  describe('rate limit fairness (review fixes)', () => {
    it("does not count requests that fail the CSRF check, so strangers cannot burn a victim's allowance", async () => {
      const c = await client(buildApp({ ...HIGH, loginLimit: 3 }));
      for (let i = 0; i < 6; i++) {
        const res = await c.post(
          '/api/auth/login',
          { email: 'victim@appstrax.tech', password: 'whatever password' },
          null
        );
        assert.equal(res.status, 403);
      }
      const res = await c.post('/api/auth/login', {
        email: 'victim@appstrax.tech',
        password: 'whatever password',
      });
      assert.equal(res.status, 401, 'a real attempt is still allowed');
    });

    it('does not let one IP lock another IP out of an email address', async () => {
      const app = buildApp({ ...HIGH, loginLimit: 3, trustProxy: 1 });
      const from = async (ip: string) => {
        const agent = request.agent(app);
        const { body: csrf } = await agent.get('/api/auth/csrf').set('X-Forwarded-For', ip);
        return (email: string) =>
          agent
            .post('/api/auth/login')
            .set('X-Forwarded-For', ip)
            .set('Origin', ORIGIN)
            .set('X-CSRF-Token', csrf.token)
            .send({ email, password: 'wrong password!!' });
      };
      const attacker = await from('203.0.113.1');
      const victim = await from('203.0.113.2');
      for (let i = 0; i < 3; i++) await attacker('victim@appstrax.tech');
      assert.equal((await attacker('victim@appstrax.tech')).status, 429);
      assert.equal((await victim('victim@appstrax.tech')).status, 401);
    });

    it('lets a shared office IP make many signup attempts (default limits)', async () => {
      const { post } = await client(buildApp({ globalLimit: 10_000 }));
      for (let i = 0; i < 8; i++) {
        const res = await post(
          '/api/auth/signup',
          body({ email: `typo${i}@appstrax.tech`, password: 'short' })
        );
        assert.equal(res.status, 400, `attempt ${i + 1}`);
      }
      const ok = await post('/api/auth/signup', body({ email: 'real@appstrax.tech' }));
      assert.equal(ok.status, 201);
    });

    it('still limits repeated signups for one email address (default limits)', async () => {
      const { post } = await client(buildApp({ globalLimit: 10_000 }));
      for (let i = 0; i < 5; i++) {
        assert.equal((await post('/api/auth/signup', body({ password: 'short' }))).status, 400);
      }
      assert.equal((await post('/api/auth/signup', body({ password: 'short' }))).status, 429);
    });
  });

  it('sends security headers and never caches API responses', async () => {
    const res = await request(buildApp({ ...HIGH })).get('/api/auth/me');
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.equal(res.headers['x-powered-by'], undefined);
    assert.match(res.headers['cache-control'] ?? '', /no-store/);
    assert.match(res.headers['content-security-policy'] ?? '', /script-src 'self'/);
  });

  it('only forces HTTPS (HSTS, upgrade-insecure-requests) in production', async () => {
    const res = await request(buildApp({ ...HIGH })).get('/api/auth/me');
    assert.equal(res.headers['strict-transport-security'], undefined);
    assert.doesNotMatch(res.headers['content-security-policy'] ?? '', /upgrade-insecure-requests/);
  });
});

describe('serving the Angular app', () => {
  let dir: string;
  before(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'skill-ladder-static-'));
    writeFileSync(
      path.join(dir, 'index.html'),
      '<!doctype html><title>Skill Ladder</title><app-root></app-root>'
    );
    writeFileSync(path.join(dir, 'main.js'), 'console.log(1)');
  });
  after(() => rmSync(dir, { recursive: true, force: true }));

  it('serves index.html at / and for client-side routes like /signup', async () => {
    const app = buildApp({ ...HIGH, staticDir: dir });
    const root = await request(app).get('/');
    assert.equal(root.status, 200);
    assert.match(root.text, /<app-root>/);
    const signup = await request(app).get('/signup');
    assert.equal(signup.status, 200);
    assert.match(signup.text, /<app-root>/);
    assert.equal((await request(app).get('/main.js')).status, 200);
  });

  it('answers unknown /api paths with JSON 404, not the app', async () => {
    const res = await request(buildApp({ ...HIGH, staticDir: dir })).get('/api/nope');
    assert.equal(res.status, 404);
    assert.match(res.headers['content-type'] ?? '', /json/);
  });

  it('does not serve the app for non-GET requests', async () => {
    const res = await request(buildApp({ ...HIGH, staticDir: dir })).post('/signup');
    assert.equal(res.status, 404);
  });
});
