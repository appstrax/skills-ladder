import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';

import request from 'supertest';

import { SEED_LADDERS } from '@shared/seed-catalogue';

import { buildApp } from './app';
import { config } from './config';
import { pool, query } from './db';
import { migrate } from './migrate';
import { setRole } from './users';

const ORIGIN = config.publicOrigin;
const HIGH = { signupLimit: 1000, signupEmailLimit: 1000, loginLimit: 1000, globalLimit: 10_000 };
const FAST = {
  hashPassword: async (p: string) => `plain:${p}`,
  verifyPassword: async (hash: string, p: string) => hash === `plain:${p}`,
  verifyAgainstDummy: async () => {},
};

// The seed has no career stages; each test adds two to the first path and removes them after.
const PATH = SEED_LADDERS[0];
const FIRST = { id: `${PATH.id}.stage-0`, title: 'Associate', afterRung: 0, xp: 300 };
const SECOND = { id: `${PATH.id}.stage-1`, title: 'Engineer', afterRung: 1, xp: 600 };
const RUNG_0 = PATH.rungs[0].courseIds;
const RUNG_1 = PATH.rungs[1].courseIds;
/** A course from another path, which an admin can add to this one. */
const ELSEWHERE = SEED_LADDERS[1].rungs[0].courseIds[0];

type Agent = ReturnType<typeof request.agent>;

/** A signed-up account in its own cookie jar, with helpers that send CSRF like the browser. */
async function account(app: ReturnType<typeof buildApp>, first: string) {
  const agent: Agent = request.agent(app);
  const { body: csrf } = await agent.get('/api/auth/csrf');
  const send = (url: string, data?: object) =>
    agent.post(url).set('Origin', ORIGIN).set('X-CSRF-Token', csrf.token).send(data);
  const email = `${first.toLowerCase()}@appstrax.tech`;
  const res = await agent
    .post('/api/auth/signup')
    .set('Origin', ORIGIN)
    .set('X-CSRF-Token', csrf.token)
    .send({
      firstName: first,
      lastName: 'Tester',
      username: first.toLowerCase(),
      email,
      password: 'x7#Qm2!vLp9z',
    });
  assert.equal(res.status, 201);
  return {
    id: res.body.user.id as number,
    email,
    get: (url: string) => agent.get(url),
    post: send,
    /** Asks for a stage to be signed off. */
    ask: (stageId: string) => send(`/api/me/learner/stages/${stageId}/signoff`),
    /** Signed in, but sends no CSRF token: what a forged cross-site request would look like. */
    forged: (url: string) => agent.post(url).set('Origin', ORIGIN).send({}),
  };
}

/** Finishes catalogue courses for a learner, as an admin's verification would. */
async function finish(userId: number, courseIds: readonly string[]): Promise<void> {
  for (const id of courseIds) {
    await query(
      `INSERT INTO course_records (user_id, course_id, title, xp, progress, finished_on)
       VALUES (?, ?, ?, 100, 100, UTC_DATE())`,
      [userId, id, id]
    );
  }
}

describe('career stage sign-off API', () => {
  let app: ReturnType<typeof buildApp>;

  before(async () => {
    assert.match(config.db.name, /_test$/);
    await migrate();
    app = buildApp({ ...HIGH, deps: FAST });
  });

  beforeEach(async () => {
    await query('DELETE FROM sessions');
    await query('DELETE FROM users');
    for (const m of [FIRST, SECOND]) {
      await query(
        'INSERT INTO path_milestones (id, path_id, title, after_rung, xp) VALUES (?, ?, ?, ?, ?)',
        [m.id, PATH.id, m.title, m.afterRung, m.xp]
      );
    }
  });

  afterEach(async () => {
    await query('DELETE FROM path_milestones WHERE path_id = ?', [PATH.id]);
    await query('DELETE FROM path_rung_courses WHERE path_id = ? AND course_id = ?', [
      PATH.id,
      ELSEWHERE,
    ]);
  });

  after(async () => {
    await pool.end();
  });

  /** A learner who finished the first rung, and an admin. */
  async function setUp() {
    const jane = await account(app, 'Jane');
    const ada = await account(app, 'Ada');
    await setRole(ada.email, 'admin');
    await finish(jane.id, RUNG_0);
    return { jane, ada };
  }

  it('lets a learner ask once every course up to the stage is finished', async () => {
    const jane = await account(app, 'Jane');
    const early = await jane.ask(FIRST.id);
    assert.equal(early.status, 409);
    assert.match(early.body.errors.form, /Finish every course/);

    await finish(jane.id, RUNG_0);
    const res = await jane.ask(FIRST.id);
    assert.equal(res.status, 201);
    const [asked] = res.body.snapshot.stageRequests;
    assert.equal(asked.stageId, FIRST.id);
    assert.equal(asked.pathId, PATH.id);
    assert.equal(asked.status, 'pending');
    assert.equal(asked.decision, null);
    assert.match(asked.requestedAt, /^\d{4}-\d\d-\d\dT/);

    const again = await jane.ask(FIRST.id);
    assert.equal(again.status, 409);
    assert.match(again.body.errors.form, /already asked/);
  });

  it('refuses a stage that doesn’t exist, a bad id and a forged request', async () => {
    const { jane } = await setUp();
    assert.equal((await jane.ask(`${PATH.id}.stage-9`)).status, 404);
    assert.equal((await jane.ask('bad%20id')).status, 404);
    assert.equal((await jane.forged(`/api/me/learner/stages/${FIRST.id}/signoff`)).status, 403);
    assert.equal(
      (await request(app).post(`/api/me/learner/stages/${FIRST.id}/signoff`)).status,
      401
    );
  });

  it('lists requests for admins only, with the courses they rest on', async () => {
    const { jane, ada } = await setUp();
    await jane.ask(FIRST.id);

    const refused = await jane.get('/api/admin/review');
    assert.equal(refused.status, 403);
    assert.equal(refused.body.stages, undefined);

    const { body } = await ada.get('/api/admin/review');
    assert.equal(body.stages.length, 1);
    const [r] = body.stages;
    assert.deepEqual(r.learner, { id: jane.id, name: 'Jane Tester' });
    assert.equal(r.pathName, PATH.name);
    assert.equal(r.stageTitle, FIRST.title);
    assert.equal(r.xp, FIRST.xp);
    assert.equal(r.ready, true);
    assert.equal(r.waitingOn, null);
    assert.deepEqual(
      r.courses.map((c: { id: string; finished: boolean }) => [c.id, c.finished]),
      RUNG_0.map((id) => [id, true])
    );
    assert.deepEqual(body.decidedStages, []);
  });

  it('approves a stage: signs it off, adds its XP once and tells the learner', async () => {
    const { jane, ada } = await setUp();
    await jane.ask(FIRST.id);
    const id = (await ada.get('/api/admin/review')).body.stages[0].id;

    // Employees can't decide, with or without a token.
    assert.equal((await jane.post(`/api/admin/stages/${id}/approve`)).status, 403);
    assert.equal((await ada.forged(`/api/admin/stages/${id}/approve`)).status, 403);

    const res = await ada.post(`/api/admin/stages/${id}/approve`, { note: '' });
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.stages, []);
    const [decided] = res.body.decidedStages;
    assert.equal(decided.status, 'approved');
    assert.equal(decided.decision.by, 'Ada Tester');
    assert.match(decided.decision.at, /^\d{4}-/);

    // Deciding again finds nothing waiting, so no second XP.
    assert.equal((await ada.post(`/api/admin/stages/${id}/approve`)).status, 404);
    const { body } = await jane.get('/api/me/learner');
    assert.deepEqual(body.snapshot.signedOff, [FIRST.id]);
    assert.equal(body.snapshot.bonusXp, FIRST.xp);
    assert.equal(body.snapshot.stageRequests[0].status, 'approved');

    // A held stage can't be asked for again, so it can't pay twice.
    const again = await jane.ask(FIRST.id);
    assert.equal(again.status, 409);
    assert.match(again.body.errors.form, /already hold/);

    const notes = await query<{ kind: string; title: string; link: string }>(
      'SELECT kind, title, link FROM notifications WHERE user_id = ?',
      [jane.id]
    );
    assert.deepEqual(notes, [
      {
        kind: 'stage_decision',
        title: 'Career stage reached',
        link: `/my-path/${PATH.id}?stage=${FIRST.id}`,
      },
    ]);
  });

  it('declines only with a note, which the learner sees, and lets them ask again', async () => {
    const { jane, ada } = await setUp();
    await jane.ask(FIRST.id);
    const id = (await ada.get('/api/admin/review')).body.stages[0].id;

    const bare = await ada.post(`/api/admin/stages/${id}/decline`, { note: '  ' });
    assert.equal(bare.status, 400);
    assert.match(bare.body.errors.form, /what’s missing/);

    const res = await ada.post(`/api/admin/stages/${id}/decline`, { note: 'Pair on an on-call' });
    assert.equal(res.status, 200);
    assert.equal(res.body.decidedStages[0].status, 'declined');

    const { body } = await jane.get('/api/me/learner');
    assert.deepEqual(body.snapshot.signedOff, []);
    assert.equal(body.snapshot.bonusXp, 0);
    const [declined] = body.snapshot.stageRequests;
    assert.equal(declined.status, 'declined');
    assert.equal(declined.decision.note, 'Pair on an on-call');

    const notes = await query<{ kind: string; title: string; detail: string }>(
      'SELECT kind, title, detail FROM notifications WHERE user_id = ?',
      [jane.id]
    );
    assert.deepEqual(notes, [
      {
        kind: 'stage_decision',
        title: 'Career stage not signed off',
        detail: `${FIRST.title}: Pair on an on-call`,
      },
    ]);

    // Asking again keeps the decline as history.
    const again = await jane.ask(FIRST.id);
    assert.equal(again.status, 201);
    const [current] = again.body.snapshot.stageRequests;
    assert.equal(current.status, 'pending');
    assert.equal(current.history.length, 1);
    assert.equal(current.history[0].outcome, 'declined');
  });

  it('won’t take a later stage until each earlier one is held or waiting', async () => {
    const { jane } = await setUp();
    await finish(jane.id, RUNG_1);
    const early = await jane.ask(SECOND.id);
    assert.equal(early.status, 409);
    assert.match(early.body.errors.form, new RegExp(`Ask for ${FIRST.title} first`));
    assert.equal((await jane.ask(FIRST.id)).status, 201);
    assert.equal((await jane.ask(SECOND.id)).status, 201);
  });

  it('approves stages in ladder order', async () => {
    const { jane, ada } = await setUp();
    await finish(jane.id, RUNG_1);
    await jane.ask(FIRST.id);
    await jane.ask(SECOND.id);
    const { body } = await ada.get('/api/admin/review');
    const second = body.stages.find((s: { stageId: string }) => s.stageId === SECOND.id);
    const first = body.stages.find((s: { stageId: string }) => s.stageId === FIRST.id);
    assert.equal(second.waitingOn, FIRST.title);

    const early = await ada.post(`/api/admin/stages/${second.id}/approve`);
    assert.equal(early.status, 409);
    assert.match(early.body.errors.form, new RegExp(`Sign off ${FIRST.title} first`));

    assert.equal((await ada.post(`/api/admin/stages/${first.id}/approve`)).status, 200);
    assert.equal((await ada.post(`/api/admin/stages/${second.id}/approve`)).status, 200);
    const learner = await jane.get('/api/me/learner');
    assert.deepEqual(learner.body.snapshot.signedOff, [FIRST.id, SECOND.id]);
    assert.equal(learner.body.snapshot.bonusXp, FIRST.xp + SECOND.xp);
  });

  it('keeps a request the ladder has moved under, marked not ready', async () => {
    const { jane, ada } = await setUp();
    await jane.ask(FIRST.id);
    // An admin adds an unfinished course to the first rung.
    await query(
      'INSERT INTO path_rung_courses (path_id, rung_position, course_id, sort) VALUES (?, 0, ?, 99)',
      [PATH.id, ELSEWHERE]
    );
    const { body } = await ada.get('/api/admin/review');
    const [r] = body.stages;
    assert.equal(r.ready, false);
    assert.equal(r.courses.at(-1).finished, false);

    const refused = await ada.post(`/api/admin/stages/${r.id}/approve`);
    assert.equal(refused.status, 409);
    assert.match(refused.body.errors.form, /hasn’t finished/);
    // Declining still works.
    const declined = await ada.post(`/api/admin/stages/${r.id}/decline`, { note: 'New course' });
    assert.equal(declined.status, 200);
  });

  it('keeps a request whose stage was removed, which can only be declined', async () => {
    const { jane, ada } = await setUp();
    await jane.ask(FIRST.id);
    await query('DELETE FROM path_milestones WHERE id = ?', [FIRST.id]);
    const { body } = await ada.get('/api/admin/review');
    const [r] = body.stages;
    assert.equal(r.stageTitle, FIRST.title);
    assert.equal(r.ready, false);
    assert.equal(r.xp, 0);
    assert.deepEqual(r.courses, []);
    assert.equal((await ada.post(`/api/admin/stages/${r.id}/approve`)).status, 409);
    assert.equal(
      (await ada.post(`/api/admin/stages/${r.id}/decline`, { note: 'Gone' })).status,
      200
    );
  });

  it('doesn’t let an admin sign off their own stage', async () => {
    const { ada } = await setUp();
    await finish(ada.id, RUNG_0);
    await ada.ask(FIRST.id);
    const id = (await ada.get('/api/admin/review')).body.stages[0].id;
    assert.equal((await ada.post(`/api/admin/stages/${id}/approve`)).status, 403);
  });
});
