import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';

import request from 'supertest';

import { buildApp } from './app';
import { config } from './config';
import { pool, query } from './db';
import { migrate } from './migrate';
import { setRole } from './users';

const ORIGIN = config.publicOrigin;
const PASSWORD = 'x7#Qm2!vLp9z';
const HIGH = { signupLimit: 1000, signupEmailLimit: 1000, loginLimit: 1000, globalLimit: 10_000 };
// Cheap hashing keeps the suite fast; the auth tests cover the real argon2 settings.
const FAST = {
  hashPassword: async (p: string) => `plain:${p}`,
  verifyPassword: async (hash: string, p: string) => hash === `plain:${p}`,
  verifyAgainstDummy: async () => {},
};

/** Signs up a fresh account in its own cookie jar and returns that browser-like client. */
async function signedIn(app: ReturnType<typeof buildApp>, first: string, email: string) {
  const agent = request.agent(app);
  const { body: csrf } = await agent.get('/api/auth/csrf');
  const res = await agent
    .post('/api/auth/signup')
    .set('Origin', ORIGIN)
    .set('X-CSRF-Token', csrf.token)
    .send({
      firstName: first,
      lastName: 'Tester',
      username: first.toLowerCase(),
      email,
      password: PASSWORD,
    });
  assert.equal(res.status, 201);
  return { agent, user: res.body.user as { id: number; role: string } };
}

describe('admin API', () => {
  let app: ReturnType<typeof buildApp>;

  before(async () => {
    assert.match(config.db.name, /_test$/);
    await migrate();
    app = buildApp({ ...HIGH, deps: FAST });
  });

  beforeEach(async () => {
    await query('DELETE FROM sessions');
    await query('DELETE FROM users');
  });

  after(async () => {
    await pool.end();
  });

  it('gives new accounts the employee role, and /me reports the current role', async () => {
    const { agent, user } = await signedIn(app, 'Jane', 'jane@appstrax.tech');
    assert.equal(user.role, 'employee');

    await setRole('jane@appstrax.tech', 'admin');
    const me = await agent.get('/api/auth/me');
    assert.equal(me.body.user.role, 'admin');
  });

  it('refuses visitors who are not signed in', async () => {
    const res = await request(app).get('/api/admin/learners');
    assert.equal(res.status, 401);
  });

  it('refuses signed-in employees', async () => {
    const { agent } = await signedIn(app, 'Jane', 'jane@appstrax.tech');
    const list = await agent.get('/api/admin/learners');
    const one = await agent.get('/api/admin/learners/1');
    assert.equal(list.status, 403);
    assert.equal(one.status, 403);
    assert.equal(list.body.learners, undefined);
  });

  it('lists and searches learners for admins, without password hashes', async () => {
    const { agent } = await signedIn(app, 'Ada', 'ada@appstrax.tech');
    await signedIn(app, 'Grace', 'grace@appstrax.tech');
    await setRole('ada@appstrax.tech', 'admin');

    const all = await agent.get('/api/admin/learners');
    assert.equal(all.status, 200);
    assert.deepEqual(
      all.body.learners.map((l: { firstName: string }) => l.firstName),
      ['Ada', 'Grace']
    );
    assert.ok(!JSON.stringify(all.body).includes('plain:'));
    assert.ok(all.body.learners.every((l: { joinedAt: string }) => !!l.joinedAt));
    assert.equal(all.body.total, 2);

    const found = await agent.get('/api/admin/learners').query({ q: 'grac' });
    assert.deepEqual(
      found.body.learners.map((l: { email: string }) => l.email),
      ['grace@appstrax.tech']
    );
  });

  it('treats LIKE wildcards in a search as plain text', async () => {
    const { agent } = await signedIn(app, 'Ada', 'ada@appstrax.tech');
    await setRole('ada@appstrax.tech', 'admin');
    const res = await agent.get('/api/admin/learners').query({ q: '%' });
    assert.deepEqual(res.body.learners, []);
  });

  it('returns one learner by id, and 404 for an unknown or malformed id', async () => {
    const { agent } = await signedIn(app, 'Ada', 'ada@appstrax.tech');
    const { user: grace } = await signedIn(app, 'Grace', 'grace@appstrax.tech');
    await setRole('ada@appstrax.tech', 'admin');

    const res = await agent.get(`/api/admin/learners/${grace.id}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.learner.email, 'grace@appstrax.tech');
    assert.equal((await agent.get('/api/admin/learners/999999')).status, 404);
    assert.equal((await agent.get('/api/admin/learners/abc')).status, 404);
  });

  it('stops treating someone as an admin as soon as the role is removed', async () => {
    const { agent } = await signedIn(app, 'Ada', 'ada@appstrax.tech');
    await setRole('ada@appstrax.tech', 'admin');
    assert.equal((await agent.get('/api/admin/learners')).status, 200);
    await setRole('ada@appstrax.tech', 'employee');
    assert.equal((await agent.get('/api/admin/learners')).status, 403);
  });
});
