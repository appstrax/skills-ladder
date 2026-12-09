import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';

import request from 'supertest';

import { COMPANY_COURSE_XP } from '@shared/learner-api';
import { SEED_COURSES, SEED_ONBOARDING } from '@shared/seed-catalogue';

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
const PASSWORD = 'x7#Qm2!vLp9z';
const FREE = SEED_COURSES.filter((c) => c.price === 0)[0];
const PAID = SEED_COURSES.filter((c) => c.price > 0)[0];
const CONFIRM_ONLY = SEED_ONBOARDING.find((c) => c.steps.every((s) => s.proof === 'confirm'))!;

type App = ReturnType<typeof buildApp>;

/** A session in its own cookie jar, sending CSRF like the browser: one device. */
async function device(app: App) {
  const agent = request.agent(app);
  const { body: csrf } = await agent.get('/api/auth/csrf');
  const send = (method: 'post' | 'put', url: string, data?: object) =>
    agent[method](url).set('Origin', ORIGIN).set('X-CSRF-Token', csrf.token).send(data);
  return {
    get: (url: string) => agent.get(url),
    post: (url: string, data?: object) => send('post', url, data),
    put: (url: string, data?: object) => send('put', url, data),
    snapshot: async () => (await agent.get('/api/me/learner')).body.snapshot,
    notifications: async () => (await agent.get('/api/notifications')).body.notifications,
  };
}

/** Signs a new account up on one device, and the same account in on a second. */
async function learner(app: App, first: string) {
  const email = `${first.toLowerCase()}@appstrax.tech`;
  const a = await device(app);
  const res = await a.post('/api/auth/signup', {
    firstName: first,
    lastName: 'Tester',
    username: first.toLowerCase(),
    email,
    password: PASSWORD,
  });
  assert.equal(res.status, 201);
  const b = await device(app);
  assert.equal((await b.post('/api/auth/login', { email, password: PASSWORD })).status, 200);
  return { email, a, b };
}

describe('career data API', () => {
  let app: App;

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

  /** Jane, on two devices, has sent FREE's completion; Ada is an admin. */
  async function completionSent() {
    const jane = await learner(app, 'Jane');
    const ada = await learner(app, 'Ada');
    await setRole(ada.email, 'admin');
    await jane.a.post(`/api/me/learner/courses/${FREE.id}/start`);
    await jane.a.post(`/api/me/learner/courses/${FREE.id}/completion`, {
      kind: 'link',
      url: 'https://udemy.com/certificate/UC-1',
    });
    const id = (await ada.a.get('/api/admin/review')).body.completions[0].id as number;
    return { jane, ada, id };
  }

  describe('scenes waiting to play', () => {
    it('starts with none, and queues a course scene when an admin verifies it', async () => {
      const { jane, ada, id } = await completionSent();
      assert.deepEqual((await jane.a.snapshot()).celebrations, { courses: [], rungs: [] });

      await ada.a.post(`/api/admin/completions/${id}/verify`, {});
      assert.deepEqual((await jane.a.snapshot()).celebrations, { courses: [FREE.id], rungs: [] });
      assert.deepEqual((await jane.b.snapshot()).celebrations, { courses: [FREE.id], rungs: [] });
    });

    it('queues nothing when the completion is sent back', async () => {
      const { jane, ada, id } = await completionSent();
      await ada.a.post(`/api/admin/completions/${id}/reject`, { note: 'Wrong course' });
      assert.deepEqual((await jane.a.snapshot()).celebrations.courses, []);
    });

    it('plays a scene once: played on one device, it is gone on the other', async () => {
      const { jane, ada, id } = await completionSent();
      await ada.a.post(`/api/admin/completions/${id}/verify`, {});

      const played = await jane.a.post('/api/me/learner/celebrations/played', {
        kind: 'course',
        key: FREE.id,
        queueRung: 'platform-engineering:0',
      });
      assert.equal(played.status, 200);
      assert.deepEqual(played.body.snapshot.celebrations, {
        courses: [],
        rungs: ['platform-engineering:0'],
      });
      assert.deepEqual((await jane.b.snapshot()).celebrations, {
        courses: [],
        rungs: ['platform-engineering:0'],
      });

      await jane.b.post('/api/me/learner/celebrations/played', {
        kind: 'rung',
        key: 'platform-engineering:0',
      });
      assert.deepEqual((await jane.a.snapshot()).celebrations, { courses: [], rungs: [] });
      // Playing it again changes nothing.
      const again = await jane.a.post('/api/me/learner/celebrations/played', {
        kind: 'rung',
        key: 'platform-engineering:0',
      });
      assert.equal(again.status, 200);
    });

    it('queues an onboarding course scene when its proof is verified', async () => {
      const jane = await learner(app, 'Jane');
      const ada = await learner(app, 'Ada');
      await setRole(ada.email, 'admin');
      await jane.a.post(`/api/me/learner/onboarding/${CONFIRM_ONLY.id}`, {
        steps: CONFIRM_ONLY.steps.map((s) => ({ stepId: s.id, kind: 'confirm' })),
      });
      const id = (await ada.a.get('/api/admin/review')).body.onboarding[0].id as number;
      await ada.a.post(`/api/admin/onboarding/${id}/verify`, {});
      assert.deepEqual((await jane.b.snapshot()).celebrations.courses, [CONFIRM_ONLY.id]);
    });

    it('refuses scenes it can’t understand', async () => {
      const jane = await learner(app, 'Jane');
      for (const bad of [
        {},
        { kind: 'party', key: FREE.id },
        { kind: 'course', key: '' },
        { kind: 'course', key: 'x'.repeat(200) },
        { kind: 'rung', key: 'no-index' },
        { kind: 'course', key: FREE.id, queueRung: 'no-index' },
        { kind: 'rung', key: 'p:0', queueRung: 'p:1' },
      ]) {
        const res = await jane.a.post('/api/me/learner/celebrations/played', bad);
        assert.equal(res.status, 400, JSON.stringify(bad));
      }
    });
  });

  describe('folded rungs', () => {
    it('keeps the folds per path, for every device', async () => {
      const jane = await learner(app, 'Jane');
      assert.deepEqual((await jane.a.snapshot()).foldedRungs, {});

      const saved = await jane.a.put('/api/me/learner/folds/platform-engineering', {
        rungs: [2, 0],
      });
      assert.equal(saved.status, 200);
      await jane.a.put('/api/me/learner/folds/cloud-operations', { rungs: [1] });
      assert.deepEqual((await jane.b.snapshot()).foldedRungs, {
        'cloud-operations': [1],
        'platform-engineering': [0, 2],
      });

      // Unfolding everything is a choice too: nothing folded, not the default.
      await jane.b.put('/api/me/learner/folds/platform-engineering', { rungs: [] });
      assert.deepEqual((await jane.a.snapshot()).foldedRungs['platform-engineering'], []);
    });

    it('refuses folds it can’t understand', async () => {
      const jane = await learner(app, 'Jane');
      for (const bad of [
        {},
        { rungs: 'all' },
        { rungs: [-1] },
        { rungs: [1.5] },
        { rungs: [99] },
      ]) {
        const res = await jane.a.put('/api/me/learner/folds/platform-engineering', bad);
        assert.equal(res.status, 400, JSON.stringify(bad));
      }
      const tooLong = await jane.a.put(`/api/me/learner/folds/${'p'.repeat(200)}`, { rungs: [] });
      assert.equal(tooLong.status, 400);
    });
  });

  it('keeps each learner’s scenes and folds their own', async () => {
    const { jane, ada, id } = await completionSent();
    await ada.a.post(`/api/admin/completions/${id}/verify`, {});
    await ada.a.put('/api/me/learner/folds/platform-engineering', { rungs: [1] });
    await ada.a.post('/api/me/learner/celebrations/played', { kind: 'course', key: FREE.id });

    const mine = await jane.a.snapshot();
    assert.deepEqual(mine.celebrations.courses, [FREE.id]);
    assert.deepEqual(mine.foldedRungs, {});
    assert.deepEqual((await ada.a.snapshot()).foldedRungs, { 'platform-engineering': [1] });
    assert.equal((await request(app).get('/api/me/learner')).status, 401);
  });

  describe('decision notifications', () => {
    it('tells the learner about each decision, with read state shared across devices', async () => {
      const { jane, ada, id } = await completionSent();
      assert.deepEqual(await jane.a.notifications(), []);

      await ada.a.post(`/api/admin/completions/${id}/verify`, {});
      const [verified] = await jane.a.notifications();
      assert.equal(verified.title, 'Course verified');
      assert.equal(verified.detail, `${FREE.title} is finished · +${FREE.weight * 100} XP`);
      assert.equal(verified.link, `/courses/${FREE.id}`);
      assert.equal(verified.unread, true);

      await jane.a.post(`/api/notifications/${verified.id}/read`);
      assert.equal((await jane.b.notifications())[0].unread, false);
    });

    it('tells the learner a completion was sent back, with the note', async () => {
      const { jane, ada, id } = await completionSent();
      await ada.a.post(`/api/admin/completions/${id}/reject`, { note: 'Wrong course' });
      const [n] = await jane.b.notifications();
      assert.equal(n.title, 'Completion not verified');
      assert.equal(n.detail, `${FREE.title}: Wrong course`);
    });

    it('tells the learner about enrolment decisions', async () => {
      const jane = await learner(app, 'Jane');
      const ada = await learner(app, 'Ada');
      await setRole(ada.email, 'admin');
      const ask = { reason: 'I need this for the client project.', start: '2027-01-11' };
      await jane.a.post('/api/me/learner/requests', { ...ask, courseId: PAID.id });
      const first = (await ada.a.get('/api/admin/review')).body.requests[0].id;
      await ada.a.post(`/api/admin/requests/${first}/deny`, { note: 'Not this quarter' });
      await jane.a.post('/api/me/learner/requests', { ...ask, courseId: PAID.id });
      const second = (await ada.a.get('/api/admin/review')).body.requests[0].id;
      await ada.a.post(`/api/admin/requests/${second}/approve`, {});

      const [approved, denied] = await jane.b.notifications();
      assert.deepEqual(
        { title: approved.title, detail: approved.detail, link: approved.link },
        {
          title: 'Enrolment approved',
          detail: `You can start ${PAID.title} now`,
          link: `/courses/${PAID.id}`,
        }
      );
      assert.equal(denied.title, 'Enrolment not approved');
      assert.equal(denied.detail, `${PAID.title}: Not this quarter`);
    });

    it('tells the learner about onboarding decisions', async () => {
      const jane = await learner(app, 'Jane');
      const ada = await learner(app, 'Ada');
      await setRole(ada.email, 'admin');
      const proof = { steps: CONFIRM_ONLY.steps.map((s) => ({ stepId: s.id, kind: 'confirm' })) };
      const link = `/company-onboarding/${CONFIRM_ONLY.id}`;

      await jane.a.post(`/api/me/learner/onboarding/${CONFIRM_ONLY.id}`, proof);
      let id = (await ada.a.get('/api/admin/review')).body.onboarding[0].id;
      await ada.a.post(`/api/admin/onboarding/${id}/reject`, { note: 'Ask IT for access' });
      await jane.a.post(`/api/me/learner/onboarding/${CONFIRM_ONLY.id}`, proof);
      id = (await ada.a.get('/api/admin/review')).body.onboarding[0].id;
      await ada.a.post(`/api/admin/onboarding/${id}/verify`, {});

      const [verified, back] = await jane.a.notifications();
      assert.deepEqual(
        { title: verified.title, detail: verified.detail, link: verified.link },
        {
          title: 'Onboarding course verified',
          detail: `${CONFIRM_ONLY.title} is done · +${COMPANY_COURSE_XP} XP`,
          link,
        }
      );
      assert.equal(back.title, 'Onboarding proof sent back');
      assert.equal(back.detail, `${CONFIRM_ONLY.title}: Ask IT for access`);
    });
  });
});
