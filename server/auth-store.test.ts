import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { after, before, beforeEach, describe, it } from 'node:test';

import { config } from './config';
import { pool, query } from './db';
import { migrate } from './migrate';
import { hashPassword, verifyPassword } from './passwords';
import { createSession, deleteSession, deleteStaleSessions, getSession } from './sessions';
import { createUser, DuplicateUserError, findUserByEmail } from './users';

const NEW_USER = {
  firstName: 'Jane',
  lastName: 'Doe',
  username: 'jane_d',
  email: 'jane@appstrax.tech',
  passwordHash: 'not-a-real-hash',
};

const sha256 = (token: string) => crypto.createHash('sha256').update(token).digest('hex');

describe('passwords', () => {
  it('hashes with argon2id, salts each hash, and verifies', async () => {
    const [a, b] = await Promise.all([
      hashPassword('correct horse battery'),
      hashPassword('correct horse battery'),
    ]);
    assert.match(a, /^\$argon2id\$/);
    assert.notEqual(a, b);
    assert.equal(await verifyPassword(a, 'correct horse battery'), true);
    assert.equal(await verifyPassword(a, 'wrong horse battery'), false);
  });

  it('returns false rather than throwing for a malformed hash', async () => {
    assert.equal(await verifyPassword('not-a-hash', 'whatever'), false);
  });
});

describe('users and sessions', () => {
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

  it('creates a user and returns it without the hash', async () => {
    const user = await createUser(NEW_USER);
    assert.deepEqual(user, {
      id: user.id,
      firstName: 'Jane',
      lastName: 'Doe',
      username: 'jane_d',
      email: 'jane@appstrax.tech',
      role: 'employee',
    });
    assert.equal('passwordHash' in user, false);
    const found = await findUserByEmail('jane@appstrax.tech');
    assert.equal(found?.passwordHash, 'not-a-real-hash');
    assert.equal(await findUserByEmail('nobody@appstrax.tech'), null);
  });

  it('throws DuplicateUserError for the email field when an email is repeated', async () => {
    await createUser(NEW_USER);
    await assert.rejects(
      createUser({ ...NEW_USER, username: 'someone_else' }),
      (error) => error instanceof DuplicateUserError && error.field === 'email'
    );
  });

  it('throws DuplicateUserError for the username field when a username is repeated', async () => {
    await createUser(NEW_USER);
    await assert.rejects(
      createUser({ ...NEW_USER, email: 'other@appstrax.tech' }),
      (error) => error instanceof DuplicateUserError && error.field === 'username'
    );
  });

  it('reports the email when both the email and the username are taken', async () => {
    await createUser(NEW_USER);
    await assert.rejects(
      createUser(NEW_USER),
      (error) => error instanceof DuplicateUserError && error.field === 'email'
    );
  });

  it('lets exactly one of two simultaneous signups with the same email win', async () => {
    const results = await Promise.allSettled([createUser(NEW_USER), createUser(NEW_USER)]);
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    const failed = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    assert.ok(failed.reason instanceof DuplicateUserError);
  });

  it('returns the user for a fresh session token and nothing for unknown tokens', async () => {
    const user = await createUser(NEW_USER);
    const token = await createSession(user.id);
    assert.deepEqual(await getSession(token), user);
    assert.equal(await getSession('unknown-token'), null);
    assert.equal(await getSession(''), null);
  });

  it('stores only the SHA-256 of the token', async () => {
    const user = await createUser(NEW_USER);
    const token = await createSession(user.id);
    const rows = await query<{ id: string }>('SELECT id FROM sessions');
    assert.deepEqual(rows, [{ id: sha256(token) }]);
    assert.match(rows[0].id, /^[0-9a-f]{64}$/);
    assert.notEqual(rows[0].id, token);
  });

  it('expires a session after 8 hours without use', async () => {
    const user = await createUser(NEW_USER);
    const token = await createSession(user.id);
    await query('UPDATE sessions SET last_seen_at = NOW(3) - INTERVAL 9 HOUR WHERE id = ?', [
      sha256(token),
    ]);
    assert.equal(await getSession(token), null);
  });

  it('keeps a session alive while it is used, up to the 7 day limit', async () => {
    const user = await createUser(NEW_USER);
    const token = await createSession(user.id);
    await query('UPDATE sessions SET last_seen_at = NOW(3) - INTERVAL 7 HOUR WHERE id = ?', [
      sha256(token),
    ]);
    assert.deepEqual(await getSession(token), user);
    const [row] = await query<{ recent: number }>(
      'SELECT last_seen_at > NOW(3) - INTERVAL 1 HOUR AS recent FROM sessions WHERE id = ?',
      [sha256(token)]
    );
    assert.equal(Number(row.recent), 1);

    await query('UPDATE sessions SET expires_at = NOW(3) - INTERVAL 1 MINUTE WHERE id = ?', [
      sha256(token),
    ]);
    assert.equal(await getSession(token), null);
  });

  it('deletes one session without touching the others', async () => {
    const user = await createUser(NEW_USER);
    const a = await createSession(user.id);
    const b = await createSession(user.id);
    await deleteSession(a);
    assert.equal(await getSession(a), null);
    assert.deepEqual(await getSession(b), user);
  });

  it('sweeps expired and idle sessions but keeps live ones', async () => {
    const user = await createUser(NEW_USER);
    const live = await createSession(user.id);
    const expired = await createSession(user.id);
    const idle = await createSession(user.id);
    await query('UPDATE sessions SET expires_at = NOW(3) - INTERVAL 1 MINUTE WHERE id = ?', [
      sha256(expired),
    ]);
    await query('UPDATE sessions SET last_seen_at = NOW(3) - INTERVAL 9 HOUR WHERE id = ?', [
      sha256(idle),
    ]);

    await deleteStaleSessions();

    const left = await query<{ id: string }>('SELECT id FROM sessions');
    assert.deepEqual(left, [{ id: sha256(live) }]);
  });

  it('does not sweep on the login path', async () => {
    const user = await createUser(NEW_USER);
    const old = await createSession(user.id);
    await query('UPDATE sessions SET expires_at = NOW(3) - INTERVAL 1 MINUTE WHERE id = ?', [
      sha256(old),
    ]);
    await createSession(user.id);
    assert.equal((await query('SELECT id FROM sessions')).length, 2);
  });

  it('touches last_seen_at at most about once a minute', async () => {
    const user = await createUser(NEW_USER);
    const token = await createSession(user.id);
    await query('UPDATE sessions SET last_seen_at = NOW(3) - INTERVAL 30 SECOND WHERE id = ?', [
      sha256(token),
    ]);
    await getSession(token);
    const [fresh] = await query<{ stale: number }>(
      'SELECT last_seen_at < NOW(3) - INTERVAL 20 SECOND AS stale FROM sessions WHERE id = ?',
      [sha256(token)]
    );
    assert.equal(Number(fresh.stale), 1, 'a recent touch is not repeated');
  });

  it('removes sessions when the user is deleted', async () => {
    const user = await createUser(NEW_USER);
    await createSession(user.id);
    await query('DELETE FROM users WHERE id = ?', [user.id]);
    assert.deepEqual(await query('SELECT id FROM sessions'), []);
  });
});
