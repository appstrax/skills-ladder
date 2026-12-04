import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';

import request from 'supertest';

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
const COURSE = { title: 'Kubernetes core', xp: 600 };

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
      pathId: null,
      pathChosen: false,
      onboarded: false,
      bonusXp: 0,
      dailyDoneOn: null,
      companyDone: [],
      courseRecords: {},
      enrolmentRequests: [],
      signedOff: [],
      seededPaths: [],
    });
  });

  it('saves profile choices, adds XP, and rejects bad values', async () => {
    const jane = await account(app, 'Jane');
    const res = await jane.patch('/api/me/learner/profile', {
      personality: { code: 'INTJ', closeCode: 'INTP' },
      characterId: 'tinkerer',
      onboarded: true,
      companyDone: ['time-tracker'],
      addXp: 150,
    });
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.snapshot.personality, { code: 'INTJ', closeCode: 'INTP' });
    // 150 for the review, plus 100 counted by the server for the onboarding course.
    assert.equal(res.body.snapshot.bonusXp, 250);
    assert.deepEqual(res.body.snapshot.companyDone, ['time-tracker']);

    for (const bad of [{ personality: { code: 'NOPE', closeCode: null } }, { addXp: 5000 }]) {
      assert.equal((await jane.patch('/api/me/learner/profile', bad)).status, 400);
    }
    const after = await jane.get('/api/me/learner');
    assert.equal(after.body.snapshot.bonusXp, 250);
  });

  it('counts onboarding-course and daily-challenge XP once each, whatever the browser sends', async () => {
    const jane = await account(app, 'Jane');
    await jane.patch('/api/me/learner/profile', { companyDone: ['time-tracker', 'cadence'] });
    await jane.patch('/api/me/learner/profile', { companyDone: ['time-tracker'] });
    const daily = { dailyDone: { on: '2026-12-04', xp: 50 } };
    await jane.patch('/api/me/learner/profile', daily);
    await jane.patch('/api/me/learner/profile', daily);
    const s = (await jane.get('/api/me/learner')).body.snapshot;
    assert.equal(s.bonusXp, 250);
    assert.equal(s.dailyDoneOn, '2026-12-04');
    const tooMuch = { dailyDone: { on: '2026-12-05', xp: 5000 } };
    assert.equal((await jane.patch('/api/me/learner/profile', tooMuch)).status, 400);
  });

  it('refuses changes without the CSRF token', async () => {
    const jane = await account(app, 'Jane');
    const agent = request.agent(app);
    await agent.get('/api/auth/csrf');
    const res = await request(app)
      .patch('/api/me/learner/profile')
      .set('Origin', ORIGIN)
      .send({ addXp: 100 });
    assert.ok([401, 403].includes(res.status));
    assert.equal((await jane.get('/api/me/learner')).body.snapshot.bonusXp, 0);
  });

  it('seeds only a learner’s first path, once, keeping their own records', async () => {
    const jane = await account(app, 'Jane');
    await jane.post('/api/me/learner/courses/p.1/start', COURSE);
    const seed = {
      'p.1': { title: 'Seeded', xp: 100, progress: 100 },
      'p.2': { title: 'Two', xp: 200, progress: 100 },
    };
    await jane.post('/api/me/learner/path', { pathId: 'p', seed, seedSignedOff: ['p.stage-0'] });
    const again = await jane.post('/api/me/learner/path', {
      pathId: 'q',
      seed: { 'q.1': { title: 'Three', xp: 300, progress: 100 } },
      seedSignedOff: ['q.stage-0'],
    });
    const s = again.body.snapshot;
    assert.equal(s.pathId, 'q');
    assert.equal(s.pathChosen, true);
    assert.deepEqual(Object.keys(s.courseRecords).sort(), ['p.1', 'p.2']);
    assert.equal(s.courseRecords['p.1'].progress, 0);
    assert.deepEqual(s.signedOff, ['p.stage-0']);
    assert.deepEqual(s.seededPaths, ['p']);
  });

  describe('course requests', () => {
    const ask = {
      courseId: 'c.1',
      ...COURSE,
      reason: 'For the client rollout',
      start: 'Next week',
    };

    it('keeps one pending request per course, and lets the learner withdraw it', async () => {
      const jane = await account(app, 'Jane');
      assert.equal((await jane.post('/api/me/learner/requests', ask)).status, 201);
      assert.equal((await jane.post('/api/me/learner/requests', ask)).status, 409);
      assert.equal((await jane.del('/api/me/learner/requests/c.1')).status, 200);
      assert.equal((await jane.del('/api/me/learner/requests/c.1')).status, 404);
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
      assert.equal((await jane.post('/api/me/learner/courses/c.1/start', COURSE)).status, 409);
      const id = (await ada.get('/api/admin/review')).body.requests[0].id;
      await ada.post(`/api/admin/requests/${id}/deny`, {});
      assert.equal((await jane.post('/api/me/learner/courses/c.1/start', COURSE)).status, 409);
    });

    it('takes one of two requests sent at once, and turns the other away cleanly', async () => {
      const jane = await account(app, 'Jane');
      for (let round = 0; round < 5; round++) {
        const courseId = `race.${round}`;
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
      assert.deepEqual(mine.courseRecords['c.1'], {
        title: 'Kubernetes core',
        xp: 600,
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
      await jane.post('/api/me/learner/courses/c.1/start', COURSE);
      return { jane, ada };
    }

    it('awards XP only when an admin verifies, and only once', async () => {
      const { jane, ada } = await started();
      const sent = await jane.post('/api/me/learner/courses/c.1/completion', {
        kind: 'link',
        url: 'https://udemy.com/certificate/UC-1',
      });
      assert.equal(sent.status, 201);
      assert.equal(sent.body.snapshot.courseRecords['c.1'].progress, 0);
      assert.equal(sent.body.snapshot.bonusXp, 0);

      const id = (await ada.get('/api/admin/review')).body.completions[0].id;
      await ada.post(`/api/admin/completions/${id}/verify`, {});
      assert.equal((await ada.post(`/api/admin/completions/${id}/verify`, {})).status, 404);

      const mine = (await jane.get('/api/me/learner')).body.snapshot;
      assert.equal(mine.courseRecords['c.1'].progress, 100);
      assert.match(mine.courseRecords['c.1'].finishedOn, /^\d{4}-\d{2}-\d{2}$/);
      assert.equal(mine.courseRecords['c.1'].completion.review.by, 'Ada Tester');
      assert.equal(mine.bonusXp, 600);
      const finished = await jane.post('/api/me/learner/courses/c.1/completion', {
        kind: 'link',
        url: 'https://x.test',
      });
      assert.equal(finished.status, 409);
    });

    it('needs a note to reject, keeps the course open, and lets the learner resend', async () => {
      const { jane, ada } = await started();
      await jane.post('/api/me/learner/courses/c.1/completion', {
        kind: 'link',
        url: 'https://a.test',
      });
      const id = (await ada.get('/api/admin/review')).body.completions[0].id;
      assert.equal((await ada.post(`/api/admin/completions/${id}/reject`, {})).status, 400);
      await ada.post(`/api/admin/completions/${id}/reject`, { note: 'Wrong course' });

      await jane.post('/api/me/learner/courses/c.1/completion', {
        kind: 'link',
        url: 'https://b.test',
      });
      const claim = (await jane.get('/api/me/learner')).body.snapshot.courseRecords['c.1']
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
      assert.equal((await jane.post('/api/me/learner/courses/c.9/completion', link)).status, 409);
      await jane.post('/api/me/learner/courses/c.1/completion', link);
      assert.equal((await jane.post('/api/me/learner/courses/c.1/completion', link)).status, 409);
    });

    it('stores a real certificate, serves it only to its learner and admins, safely', async () => {
      const { jane, ada } = await started();
      const bob = await account(app, 'Bob');
      const sent = await jane.post('/api/me/learner/courses/c.1/completion', {
        kind: 'file',
        name: 'cert.png',
        type: 'image/png',
        base64: PNG.toString('base64'),
      });
      assert.equal(sent.status, 201);
      const claim = sent.body.snapshot.courseRecords['c.1'].completion;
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
      const sent = await jane.post('/api/me/learner/courses/c.1/completion', {
        kind: 'file',
        name: 'cert.pdf',
        type: 'application/pdf',
        base64: pdf.toString('base64'),
      });
      const id = sent.body.snapshot.courseRecords['c.1'].completion.id;
      const res = await jane.get(`/api/me/learner/completions/${id}/certificate`);
      assert.equal(res.headers['content-type'], 'application/pdf');
      assert.doesNotMatch(res.headers['content-security-policy'], /sandbox/);
      assert.equal(res.headers['x-content-type-options'], 'nosniff');
    });

    it('rejects files that are not what they claim, and files over 1 MB', async () => {
      const { jane } = await started();
      const html = Buffer.from('<script>alert(1)</script>').toString('base64');
      const fake = await jane.post('/api/me/learner/courses/c.1/completion', {
        kind: 'file',
        name: 'cert.png',
        type: 'image/png',
        base64: html,
      });
      assert.equal(fake.status, 400);
      const svg = await jane.post('/api/me/learner/courses/c.1/completion', {
        kind: 'file',
        name: 'x.svg',
        type: 'image/svg+xml',
        base64: html,
      });
      assert.equal(svg.status, 400);
      const big = Buffer.concat([PNG, Buffer.alloc(1024 * 1024)]).toString('base64');
      const tooBig = await jane.post('/api/me/learner/courses/c.1/completion', {
        kind: 'file',
        name: 'big.png',
        type: 'image/png',
        base64: big,
      });
      assert.equal(tooBig.status, 400);
      const script = await jane.post('/api/me/learner/courses/c.1/completion', {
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
