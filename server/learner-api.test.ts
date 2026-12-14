import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';

import request from 'supertest';

import { SEED_COURSES, SEED_LADDERS } from '@shared/seed-catalogue';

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
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
// The test database is seeded with the default catalogue: free (internal) and paid courses.
const FREE = SEED_COURSES.filter((c) => c.price === 0)[0];
const OTHER_FREE = SEED_COURSES.filter((c) => c.price === 0)[1];
const PAID = SEED_COURSES.filter((c) => c.price > 0)[0];
const PAID_MORE = SEED_COURSES.filter((c) => c.price > 0).slice(1, 6);

type Agent = ReturnType<typeof request.agent>;

/** A signed-up account in its own cookie jar, with helpers that send CSRF like the browser. */
async function account(app: ReturnType<typeof buildApp>, first: string) {
  const agent: Agent = request.agent(app);
  const { body: csrf } = await agent.get('/api/auth/csrf');
  const send = (method: 'post' | 'patch' | 'delete', url: string, data?: object) =>
    agent[method](url).set('Origin', ORIGIN).set('X-CSRF-Token', csrf.token).send(data);
  const res = await send('post', '/api/auth/signup', {
    firstName: first,
    lastName: 'Tester',
    username: first.toLowerCase(),
    email: `${first.toLowerCase()}@appstrax.tech`,
    password: 'x7#Qm2!vLp9z',
  });
  assert.equal(res.status, 201);
  return {
    id: res.body.user.id as number,
    email: `${first.toLowerCase()}@appstrax.tech`,
    get: (url: string) => agent.get(url),
    post: (url: string, data?: object) => send('post', url, data),
    patch: (url: string, data?: object) => send('patch', url, data),
    del: (url: string) => send('delete', url),
    /** Signed in, but sends no CSRF token: what a forged cross-site request would look like. */
    forged: (method: 'post' | 'patch', url: string, data?: object) =>
      agent[method](url).set('Origin', ORIGIN).send(data),
  };
}

describe('learner progress API', () => {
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

  it('starts every learner with an empty climb, and refuses visitors', async () => {
    assert.equal((await request(app).get('/api/me/learner')).status, 401);
    const jane = await account(app, 'Jane');
    const { body } = await jane.get('/api/me/learner');
    assert.deepEqual(body.snapshot, {
      personality: null,
      characterId: null,
      characterLook: null,
      pathId: null,
      pathChosen: false,
      onboarded: false,
      bonusXp: 0,
      dailyDoneOn: null,
      companyDone: [],
      onboarding: {},
      companyOnboarded: false,
      courseRecords: {},
      enrolmentRequests: [],
      signedOff: [],
      stageRequests: [],
      celebrations: { courses: [], rungs: [] },
      foldedRungs: {},
    });
  });

  it('saves how a learner dressed their character, and refuses unknown gear', async () => {
    const jane = await account(app, 'Jane');
    const look = {
      skin: '#c68642',
      hair: '#7a4a1e',
      hairStyle: 'long',
      eyes: '#2b6cb0',
      hat: 'goggles',
      held: 'laptop',
      shirt: 'terminal-tee',
      pants: null,
      shoes: 'black-runners',
    };
    const saved = await jane.patch('/api/me/learner/profile', {
      characterId: 'tinkerer',
      characterLook: look,
    });
    assert.equal(saved.status, 200);
    assert.deepEqual(saved.body.snapshot.characterLook, look);
    assert.deepEqual((await jane.get('/api/me/learner')).body.snapshot.characterLook, look);

    for (const bad of [
      { ...look, hat: 'tinfoil' },
      { ...look, skin: '#123456' },
      { ...look, hairStyle: 'mohawk' },
      { ...look, eyes: undefined },
      'goggles',
    ]) {
      const res = await jane.patch('/api/me/learner/profile', { characterLook: bad });
      assert.equal(res.status, 400, JSON.stringify(bad));
    }
    assert.deepEqual((await jane.get('/api/me/learner')).body.snapshot.characterLook, look);
  });

  it('saves profile choices, adds XP, and rejects bad values', async () => {
    const jane = await account(app, 'Jane');
    const res = await jane.patch('/api/me/learner/profile', {
      personality: { code: 'INTJ', closeCode: 'INTP' },
      characterId: 'tinkerer',
      onboarded: true,
      // Onboarding courses need proof an admin verifies now: saying they're done pays nothing.
      companyDone: ['time-tracker'],
      feedXp: 'review',
    });
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.snapshot.personality, { code: 'INTJ', closeCode: 'INTP' });
    // 25 for the review, counted by the server.
    assert.equal(res.body.snapshot.bonusXp, 25);
    assert.deepEqual(res.body.snapshot.companyDone, []);

    for (const bad of [
      { personality: { code: 'NOPE', closeCode: null } },
      { feedXp: 'jackpot' },
      { skipCompanyOnboarding: 'yes' },
    ]) {
      assert.equal((await jane.patch('/api/me/learner/profile', bad)).status, 400);
    }
    const after = await jane.get('/api/me/learner');
    assert.equal(after.body.snapshot.bonusXp, 25);
  });

  it('unlocks the paths without XP when an admin skips onboarding (testing shortcut)', async () => {
    const jane = await account(app, 'Jane');
    const refused = await jane.patch('/api/me/learner/profile', { skipCompanyOnboarding: true });
    assert.equal(refused.status, 403);
    assert.equal((await jane.get('/api/me/learner')).body.snapshot.companyOnboarded, false);

    await setRole(jane.email, 'admin');
    await jane.patch('/api/me/learner/profile', { skipCompanyOnboarding: true });
    const s = (await jane.get('/api/me/learner')).body.snapshot;
    assert.equal(s.companyOnboarded, true);
    assert.equal(s.bonusXp, 0);
  });

  it('counts daily-challenge XP once, whatever the browser sends', async () => {
    const jane = await account(app, 'Jane');
    // The browser can't pick the day: two different dates on one day still count once.
    await jane.patch('/api/me/learner/profile', { dailyDone: { on: '2020-01-01', xp: 50 } });
    await jane.patch('/api/me/learner/profile', { dailyDone: { on: '2020-01-02', xp: 50 } });
    const s = (await jane.get('/api/me/learner')).body.snapshot;
    assert.equal(s.bonusXp, 50);
    assert.equal(s.dailyDoneOn, new Date().toISOString().slice(0, 10));
    const tooMuch = { dailyDone: { on: '2026-12-05', xp: 5000 } };
    assert.equal((await jane.patch('/api/me/learner/profile', tooMuch)).status, 400);
  });

  it('pays the challenge once per week, and again after the week turns', async () => {
    const jane = await account(app, 'Jane');
    await jane.patch('/api/me/learner/profile', { dailyDone: { xp: 50 } });
    // Earlier the same week: already done, so no second payment.
    const monday = new Date();
    monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
    await query('UPDATE learner_profiles SET daily_done_on = ?', [
      monday.toISOString().slice(0, 10),
    ]);
    await jane.patch('/api/me/learner/profile', { dailyDone: { xp: 50 } });
    assert.equal((await jane.get('/api/me/learner')).body.snapshot.bonusXp, 50);
    // The Sunday before: a new week, so it pays again.
    monday.setUTCDate(monday.getUTCDate() - 1);
    await query('UPDATE learner_profiles SET daily_done_on = ?', [
      monday.toISOString().slice(0, 10),
    ]);
    await jane.patch('/api/me/learner/profile', { dailyDone: { xp: 50 } });
    assert.equal((await jane.get('/api/me/learner')).body.snapshot.bonusXp, 100);
  });

  it('caps team-feed XP per day and ignores amounts the browser picks', async () => {
    const jane = await account(app, 'Jane');
    await jane.patch('/api/me/learner/profile', { addXp: 1000 });
    assert.equal((await jane.get('/api/me/learner')).body.snapshot.bonusXp, 0);

    // Five reviews (125 XP) on one day earn the daily feed cap of 100.
    for (let i = 0; i < 5; i++) await jane.patch('/api/me/learner/profile', { feedXp: 'review' });
    assert.equal((await jane.get('/api/me/learner')).body.snapshot.bonusXp, 100);
    await jane.patch('/api/me/learner/profile', { feedXp: 'comment' });
    assert.equal((await jane.get('/api/me/learner')).body.snapshot.bonusXp, 100);
  });

  // Signed-in agents, so the token check itself is what refuses them, not a missing session.
  it('refuses changes without the CSRF token, from learners and admins', async () => {
    const jane = await account(app, 'Jane');
    const ada = await account(app, 'Ada');
    await setRole(ada.email, 'admin');

    const res = await jane.forged('patch', '/api/me/learner/profile', { feedXp: 'review' });
    assert.equal(res.status, 403);
    assert.equal((await jane.get('/api/me/learner')).body.snapshot.bonusXp, 0);

    const asked = await jane.post('/api/me/learner/requests', {
      courseId: PAID.id,
      reason: 'For the client rollout',
      start: 'Next week',
    });
    assert.equal(asked.status, 201);
    const id = (await ada.get('/api/admin/review')).body.requests[0].id;
    assert.equal((await ada.forged('post', `/api/admin/requests/${id}/approve`, {})).status, 403);
    assert.equal((await ada.get('/api/admin/review')).body.requests.length, 1);
  });

  // Progress only comes from the learner's own courses: no placeholder head start.
  it('chooses a path without starting or finishing anything', async () => {
    const path = SEED_LADDERS.find((p) => p.id === 'platform-engineering')!;
    const firstCourse = path.rungs[0].courseIds[0];
    const jane = await account(app, 'Jane');
    await jane.post(`/api/me/learner/courses/${firstCourse}/start`);
    const first = (await jane.post('/api/me/learner/path', { pathId: path.id })).body.snapshot;
    assert.equal(first.pathId, path.id);
    assert.equal(first.pathChosen, true);
    assert.deepEqual(Object.keys(first.courseRecords), [firstCourse]);
    assert.equal(first.courseRecords[firstCourse].progress, 0);
    assert.deepEqual(first.signedOff, []);

    const again = (await jane.post('/api/me/learner/path', { pathId: 'security' })).body.snapshot;
    assert.equal(again.pathId, 'security');
    assert.deepEqual(Object.keys(again.courseRecords), [firstCourse]);
    assert.equal((await jane.post('/api/me/learner/path', { pathId: 'nowhere' })).status, 409);
  });

  it('starts free courses straight away, and paid ones only once approved', async () => {
    const jane = await account(app, 'Jane');
    const free = await jane.post(`/api/me/learner/courses/${FREE.id}/start`, {
      title: 'Ignored',
      xp: 1000,
    });
    // Title and XP come from the catalogue, never the browser.
    assert.deepEqual(free.body.snapshot.courseRecords[FREE.id], {
      title: FREE.title,
      xp: FREE.weight * 100,
      progress: 0,
      finishedOn: null,
    });
    const paid = await jane.post(`/api/me/learner/courses/${PAID.id}/start`);
    assert.equal(paid.status, 409);
    assert.match(paid.body.errors.form, /Ask to enrol/);
    assert.equal((await jane.post('/api/me/learner/courses/no.such.course/start')).status, 409);
  });

  describe('course requests', () => {
    const ask = { courseId: PAID.id, reason: 'For the client rollout', start: 'Next week' };

    it('keeps one pending request per course, and lets the learner withdraw it', async () => {
      const jane = await account(app, 'Jane');
      assert.equal((await jane.post('/api/me/learner/requests', ask)).status, 201);
      assert.equal((await jane.post('/api/me/learner/requests', ask)).status, 409);
      assert.equal((await jane.del(`/api/me/learner/requests/${PAID.id}`)).status, 200);
      assert.equal((await jane.del(`/api/me/learner/requests/${PAID.id}`)).status, 404);
      assert.equal(
        (await jane.post('/api/me/learner/requests', { ...ask, reason: 'short' })).status,
        400
      );
    });

    it('won’t start a course while its request waits, or after it was denied', async () => {
      const jane = await account(app, 'Jane');
      const ada = await account(app, 'Ada');
      await setRole(ada.email, 'admin');
      await jane.post('/api/me/learner/requests', ask);
      assert.equal((await jane.post(`/api/me/learner/courses/${PAID.id}/start`)).status, 409);
      const id = (await ada.get('/api/admin/review')).body.requests[0].id;
      await ada.post(`/api/admin/requests/${id}/deny`, {});
      assert.equal((await jane.post(`/api/me/learner/courses/${PAID.id}/start`)).status, 409);
    });

    it('takes one of two requests sent at once, and turns the other away cleanly', async () => {
      const jane = await account(app, 'Jane');
      for (let round = 0; round < 5; round++) {
        const courseId = PAID_MORE[round].id;
        const replies = await Promise.all([
          jane.post('/api/me/learner/requests', { ...ask, courseId }),
          jane.post('/api/me/learner/requests', { ...ask, courseId }),
        ]);
        assert.deepEqual(replies.map((r) => r.status).sort(), [201, 409]);
      }
    });

    it('doesn’t let an admin decide their own request', async () => {
      const ada = await account(app, 'Ada');
      await setRole(ada.email, 'admin');
      await ada.post('/api/me/learner/requests', ask);
      const id = (await ada.get('/api/admin/review')).body.requests[0].id;
      const res = await ada.post(`/api/admin/requests/${id}/approve`, {});
      assert.equal(res.status, 403);
      assert.match(res.body.errors.form, /Another admin/);
    });

    it('reaches an admin, whose decision reaches the learner with who and when', async () => {
      const jane = await account(app, 'Jane');
      const ada = await account(app, 'Ada');
      await setRole(ada.email, 'admin');
      await jane.post('/api/me/learner/requests', ask);

      // Learners can't see or decide the queue.
      assert.equal((await jane.get('/api/admin/review')).status, 403);
      const queue = (await ada.get('/api/admin/review')).body;
      assert.equal(queue.requests.length, 1);
      assert.deepEqual(queue.requests[0].learner, { id: jane.id, name: 'Jane Tester' });
      const id = queue.requests[0].id;
      assert.equal((await jane.post(`/api/admin/requests/${id}/deny`, {})).status, 403);

      await ada.post(`/api/admin/requests/${id}/deny`, { note: 'No budget' });
      assert.equal((await ada.post(`/api/admin/requests/${id}/approve`, {})).status, 404);
      let mine = (await jane.get('/api/me/learner')).body.snapshot;
      assert.equal(mine.enrolmentRequests[0].status, 'denied');
      assert.equal(mine.enrolmentRequests[0].decision.by, 'Ada Tester');
      assert.equal(mine.enrolmentRequests[0].decision.note, 'No budget');
      assert.ok(Date.parse(mine.enrolmentRequests[0].decision.at));

      // Asking again keeps the denial on record; approving starts the course.
      await jane.post('/api/me/learner/requests', { ...ask, reason: 'Budget approved now' });
      const second = (await ada.get('/api/admin/review')).body.requests[0];
      assert.deepEqual(
        second.history.map((h: { outcome: string }) => h.outcome),
        ['denied']
      );
      await ada.post(`/api/admin/requests/${second.id}/approve`, {});
      mine = (await jane.get('/api/me/learner')).body.snapshot;
      assert.equal(mine.enrolmentRequests[0].status, 'approved');
      assert.deepEqual(mine.courseRecords[PAID.id], {
        title: PAID.title,
        xp: PAID.weight * 100,
        progress: 0,
        finishedOn: null,
      });
    });
  });

  describe('completions', () => {
    async function started() {
      const jane = await account(app, 'Jane');
      const ada = await account(app, 'Ada');
      await setRole(ada.email, 'admin');
      await jane.post(`/api/me/learner/courses/${FREE.id}/start`);
      return { jane, ada };
    }

    it('awards XP only when an admin verifies, and only once', async () => {
      const { jane, ada } = await started();
      const sent = await jane.post(`/api/me/learner/courses/${FREE.id}/completion`, {
        kind: 'link',
        url: 'https://udemy.com/certificate/UC-1',
      });
      assert.equal(sent.status, 201);
      assert.equal(sent.body.snapshot.courseRecords[FREE.id].progress, 0);
      assert.equal(sent.body.snapshot.bonusXp, 0);

      const id = (await ada.get('/api/admin/review')).body.completions[0].id;
      await ada.post(`/api/admin/completions/${id}/verify`, {});
      assert.equal((await ada.post(`/api/admin/completions/${id}/verify`, {})).status, 404);

      const mine = (await jane.get('/api/me/learner')).body.snapshot;
      assert.equal(mine.courseRecords[FREE.id].progress, 100);
      assert.match(mine.courseRecords[FREE.id].finishedOn, /^\d{4}-\d{2}-\d{2}$/);
      assert.equal(mine.courseRecords[FREE.id].completion.review.by, 'Ada Tester');
      assert.equal(mine.bonusXp, FREE.weight * 100);
      const finished = await jane.post(`/api/me/learner/courses/${FREE.id}/completion`, {
        kind: 'link',
        url: 'https://x.test',
      });
      assert.equal(finished.status, 409);
    });

    it('needs a note to reject, keeps the course open, and lets the learner resend', async () => {
      const { jane, ada } = await started();
      await jane.post(`/api/me/learner/courses/${FREE.id}/completion`, {
        kind: 'link',
        url: 'https://a.test',
      });
      const id = (await ada.get('/api/admin/review')).body.completions[0].id;
      assert.equal((await ada.post(`/api/admin/completions/${id}/reject`, {})).status, 400);
      await ada.post(`/api/admin/completions/${id}/reject`, { note: 'Wrong course' });

      await jane.post(`/api/me/learner/courses/${FREE.id}/completion`, {
        kind: 'link',
        url: 'https://b.test',
      });
      const claim = (await jane.get('/api/me/learner')).body.snapshot.courseRecords[FREE.id]
        .completion;
      assert.equal(claim.status, 'pending');
      assert.deepEqual(
        claim.history.map((h: { outcome: string; note: string }) => [h.outcome, h.note]),
        [['rejected', 'Wrong course']]
      );
    });

    it('refuses a course not started, and a second claim while one waits', async () => {
      const { jane } = await started();
      const link = { kind: 'link', url: 'https://a.test' };
      assert.equal(
        (await jane.post(`/api/me/learner/courses/${OTHER_FREE.id}/completion`, link)).status,
        409
      );
      await jane.post(`/api/me/learner/courses/${FREE.id}/completion`, link);
      assert.equal(
        (await jane.post(`/api/me/learner/courses/${FREE.id}/completion`, link)).status,
        409
      );
    });

    it('stores a real certificate, serves it only to its learner and admins, safely', async () => {
      const { jane, ada } = await started();
      const bob = await account(app, 'Bob');
      const sent = await jane.post(`/api/me/learner/courses/${FREE.id}/completion`, {
        kind: 'file',
        name: 'cert.png',
        type: 'image/png',
        base64: PNG.toString('base64'),
      });
      assert.equal(sent.status, 201);
      const claim = sent.body.snapshot.courseRecords[FREE.id].completion;
      assert.deepEqual(claim.proof, { kind: 'file', name: 'cert.png', type: 'image/png' });

      const own = await jane.get(`/api/me/learner/completions/${claim.id}/certificate`);
      assert.equal(own.status, 200);
      assert.equal(own.headers['content-type'], 'image/png');
      assert.match(own.headers['content-security-policy'], /sandbox/);
      assert.equal(own.headers['x-content-type-options'], 'nosniff');
      assert.equal(
        (await bob.get(`/api/me/learner/completions/${claim.id}/certificate`)).status,
        404
      );
      assert.equal((await bob.get(`/api/admin/completions/${claim.id}/certificate`)).status, 403);
      assert.equal((await ada.get(`/api/admin/completions/${claim.id}/certificate`)).status, 200);
    });

    it('serves a PDF so the browser’s viewer can show it, still without sniffing', async () => {
      const { jane } = await started();
      const pdf = Buffer.from('%PDF-1.4\n%test\n');
      const sent = await jane.post(`/api/me/learner/courses/${FREE.id}/completion`, {
        kind: 'file',
        name: 'cert.pdf',
        type: 'application/pdf',
        base64: pdf.toString('base64'),
      });
      const id = sent.body.snapshot.courseRecords[FREE.id].completion.id;
      const res = await jane.get(`/api/me/learner/completions/${id}/certificate`);
      assert.equal(res.headers['content-type'], 'application/pdf');
      assert.doesNotMatch(res.headers['content-security-policy'], /sandbox/);
      assert.equal(res.headers['x-content-type-options'], 'nosniff');
    });

    it('rejects files that are not what they claim, and files over 1 MB', async () => {
      const { jane } = await started();
      const html = Buffer.from('<script>alert(1)</script>').toString('base64');
      const fake = await jane.post(`/api/me/learner/courses/${FREE.id}/completion`, {
        kind: 'file',
        name: 'cert.png',
        type: 'image/png',
        base64: html,
      });
      assert.equal(fake.status, 400);
      const svg = await jane.post(`/api/me/learner/courses/${FREE.id}/completion`, {
        kind: 'file',
        name: 'x.svg',
        type: 'image/svg+xml',
        base64: html,
      });
      assert.equal(svg.status, 400);
      const big = Buffer.concat([PNG, Buffer.alloc(1024 * 1024)]).toString('base64');
      const tooBig = await jane.post(`/api/me/learner/courses/${FREE.id}/completion`, {
        kind: 'file',
        name: 'big.png',
        type: 'image/png',
        base64: big,
      });
      assert.equal(tooBig.status, 400);
      const script = await jane.post(`/api/me/learner/courses/${FREE.id}/completion`, {
        kind: 'link',
        url: 'javascript:alert(1)',
      });
      assert.equal(script.status, 400);
    });
  });

  it('shows an admin a learner’s whole climb', async () => {
    const jane = await account(app, 'Jane');
    const ada = await account(app, 'Ada');
    await setRole(ada.email, 'admin');
    await jane.patch('/api/me/learner/profile', {
      personality: { code: 'ENFP', closeCode: null },
      characterId: 'spark',
    });
    const { body } = await ada.get(`/api/admin/learners/${jane.id}`);
    assert.equal(body.learner.email, 'jane@appstrax.tech');
    assert.deepEqual(body.snapshot.personality, { code: 'ENFP', closeCode: null });
    assert.equal(body.snapshot.characterId, 'spark');
  });
});
