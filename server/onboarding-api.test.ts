import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';

import request from 'supertest';

import type { Catalogue, OnboardingCourse } from '@shared/catalogue';
import { COMPANY_COURSE_XP, type NewStepProof, type ReviewQueue } from '@shared/learner-api';
import { SEED_ONBOARDING } from '@shared/seed-catalogue';

import { buildApp } from './app';
import { seedOnboarding } from './catalogue';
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

const NEW_COURSE = {
  title: 'Expense claims',
  icon: 'coins',
  summary: 'Claim back what you spend on client work.',
  minutes: 15,
  steps: [
    {
      title: 'Send a claim',
      instructions: 'Claim a coffee from a client visit.',
      expected: 'A screenshot of your claim, sent.',
      proof: 'screenshot',
    },
    { title: 'Read the rules', instructions: '', expected: 'You read them.', proof: 'confirm' },
  ],
};
const SEED_IDS = SEED_ONBOARDING.map((c) => c.id);
const course = (id: string) => SEED_ONBOARDING.find((c) => c.id === id)!;

/** Proof of the right kind for every step of `c`. */
const proofFor = (c: Pick<OnboardingCourse, 'steps'>): { steps: NewStepProof[] } => ({
  steps: c.steps.map((s): NewStepProof => {
    if (s.proof === 'link') return { stepId: s.id, kind: 'link', url: 'https://cap.example.dev' };
    if (s.proof === 'screenshot') {
      const base64 = PNG.toString('base64');
      return { stepId: s.id, kind: 'screenshot', name: 'shot.png', type: 'image/png', base64 };
    }
    return { stepId: s.id, kind: 'confirm' };
  }),
});

/** Back to the four default onboarding courses, so every test (and file) starts the same. */
async function resetOnboarding(): Promise<void> {
  await query('DELETE FROM onboarding_submissions');
  await query('DELETE FROM onboarding_courses');
  await seedOnboarding();
}

async function account(app: ReturnType<typeof buildApp>, first: string, admin = false) {
  const agent = request.agent(app);
  const { body: csrf } = await agent.get('/api/auth/csrf');
  const send = (method: 'post' | 'put' | 'patch', url: string, data?: object) =>
    agent[method](url).set('Origin', ORIGIN).set('X-CSRF-Token', csrf.token).send(data);
  const email = `${first.toLowerCase()}@appstrax.tech`;
  await send('post', '/api/auth/signup', {
    firstName: first,
    lastName: 'Tester',
    username: first.toLowerCase(),
    email,
    password: 'x7#Qm2!vLp9z',
  });
  if (admin) await setRole(email, 'admin');
  return {
    get: (url: string) => agent.get(url),
    post: (url: string, data?: object) => send('post', url, data),
    put: (url: string, data?: object) => send('put', url, data),
    patch: (url: string, data?: object) => send('patch', url, data),
    forgedPost: (url: string, data?: object) => agent.post(url).set('Origin', ORIGIN).send(data),
  };
}

type Account = Awaited<ReturnType<typeof account>>;

const onboarding = async (who: Account): Promise<OnboardingCourse[]> =>
  ((await who.get('/api/catalogue')).body as Catalogue).onboarding;
const snapshotOf = async (who: Account) => (await who.get('/api/me/learner')).body.snapshot;
const send = (who: Account, id: string, proof: object = proofFor(course(id))) =>
  who.post(`/api/me/learner/onboarding/${id}`, proof);
const queue = async (admin: Account): Promise<ReviewQueue> =>
  (await admin.get('/api/admin/review')).body;

describe('onboarding courses API', () => {
  let app: ReturnType<typeof buildApp>;

  before(async () => {
    assert.match(config.db.name, /_test$/);
    await migrate();
    app = buildApp({ ...HIGH, deps: FAST });
  });

  beforeEach(async () => {
    await query('DELETE FROM sessions');
    await query('DELETE FROM users');
    await resetOnboarding();
  });

  after(async () => {
    await resetOnboarding();
    await pool.end();
  });

  it('serves the four default courses, in order, with the catalogue', async () => {
    const jane = await account(app, 'Jane');
    assert.deepEqual(await onboarding(jane), SEED_ONBOARDING);
    assert.equal(await seedOnboarding(), false);
  });

  describe('admin changes', () => {
    it('adds a course at the end, giving its steps ids', async () => {
      const ada = await account(app, 'Ada', true);
      const res = await ada.post('/api/admin/onboarding-courses', NEW_COURSE);
      assert.equal(res.status, 201);
      assert.deepEqual(res.body.course, {
        ...NEW_COURSE,
        id: res.body.course.id,
        steps: NEW_COURSE.steps.map((s, i) => ({
          ...s,
          id: ['send-a-claim', 'read-the-rules'][i],
        })),
        archived: false,
      });
      const jane = await account(app, 'Jane');
      assert.deepEqual(
        (await onboarding(jane)).map((c) => c.id),
        [...SEED_IDS, res.body.course.id]
      );
    });

    it('edits a course, keeping step ids through a reorder and naming new steps', async () => {
      const ada = await account(app, 'Ada', true);
      const [install, add] = course('cadence').steps;
      const edit = {
        ...NEW_COURSE,
        title: 'Cadence basics',
        steps: [add, install, { ...NEW_COURSE.steps[1], title: 'Add a ticket' }],
      };
      const res = await ada.put('/api/admin/onboarding-courses/cadence', edit);
      assert.equal(res.status, 200);
      const saved = (res.body as Catalogue).onboarding.find((c) => c.id === 'cadence')!;
      assert.equal(saved.title, 'Cadence basics');
      // The new step's title is taken by an existing id, so it gets the next free one.
      assert.deepEqual(
        saved.steps.map((s) => s.id),
        ['add-ticket', 'install-skill', 'add-a-ticket']
      );
      assert.equal((await ada.put('/api/admin/onboarding-courses/nope', edit)).status, 404);
    });

    it('archives and restores a course', async () => {
      const ada = await account(app, 'Ada', true);
      const url = '/api/admin/onboarding-courses/cadence/archive';
      const archived = await ada.post(url, { archived: true });
      assert.equal(archived.status, 200);
      const find = (c: Catalogue) => c.onboarding.find((o) => o.id === 'cadence');
      assert.equal(find(archived.body)?.archived, true);
      assert.equal(find((await ada.post(url, { archived: false })).body)?.archived, false);
      assert.equal((await ada.post(url, { archived: 'yes' })).status, 400);
    });

    it('refuses a course without a title or steps, or with an incomplete step', async () => {
      const ada = await account(app, 'Ada', true);
      const [step] = NEW_COURSE.steps;
      for (const bad of [
        { ...NEW_COURSE, title: '  ' },
        { ...NEW_COURSE, icon: 'rocket' },
        { ...NEW_COURSE, minutes: 0 },
        { ...NEW_COURSE, steps: [] },
        { ...NEW_COURSE, steps: Array(9).fill(step) },
        { ...NEW_COURSE, steps: [{ ...step, title: '' }] },
        { ...NEW_COURSE, steps: [{ ...step, expected: ' ' }] },
        { ...NEW_COURSE, steps: [{ ...step, proof: 'video' }] },
        {
          ...NEW_COURSE,
          steps: [
            { ...step, id: 'same' },
            { ...step, id: 'same' },
          ],
        },
        { ...NEW_COURSE, steps: [{ ...step, id: '../x' }] },
      ]) {
        const res = await ada.post('/api/admin/onboarding-courses', bad);
        assert.equal(res.status, 400, JSON.stringify(bad).slice(0, 120));
        assert.equal(typeof res.body.errors.form, 'string');
      }
      assert.equal((await onboarding(ada)).length, SEED_ONBOARDING.length);
    });

    it('is for admins only, and needs CSRF', async () => {
      const jane = await account(app, 'Jane');
      assert.equal((await jane.post('/api/admin/onboarding-courses', NEW_COURSE)).status, 403);
      assert.equal(
        (await jane.put('/api/admin/onboarding-courses/cadence', NEW_COURSE)).status,
        403
      );
      assert.equal(
        (await jane.post('/api/admin/onboarding-courses/cadence/archive', { archived: true }))
          .status,
        403
      );
      const ada = await account(app, 'Ada', true);
      assert.equal((await ada.forgedPost('/api/admin/onboarding-courses', NEW_COURSE)).status, 403);
      assert.equal((await onboarding(ada)).length, SEED_ONBOARDING.length);
    });
  });

  describe('sending proof', () => {
    it('keeps every step’s proof, waiting for review, without XP yet', async () => {
      const jane = await account(app, 'Jane');
      const res = await send(jane, 'cadence');
      assert.equal(res.status, 201);
      const claim = res.body.snapshot.onboarding['cadence'];
      assert.equal(claim.status, 'pending');
      assert.deepEqual(
        claim.steps.map((s: { stepId: string; title: string; proof: { kind: string } }) => [
          s.stepId,
          s.title,
          s.proof.kind,
        ]),
        course('cadence').steps.map((s) => [s.id, s.title, s.proof])
      );
      assert.deepEqual(claim.steps[1].proof, { kind: 'link', url: 'https://cap.example.dev' });
      assert.equal(res.body.snapshot.bonusXp, 0);
      assert.deepEqual(res.body.snapshot.companyDone, []);
    });

    it('refuses missing, wrong-kind or invalid proof', async () => {
      const jane = await account(app, 'Jane');
      const [shot, link, shot2] = proofFor(course('cadence')).steps;
      for (const bad of [
        { steps: [shot, link] },
        { steps: [shot, { ...link, kind: 'confirm' }, shot2] },
        { steps: [shot, { ...link, url: 'javascript:alert(1)' }, shot2] },
        { steps: [shot, link, { ...shot2, base64: Buffer.from('%PDF-1').toString('base64') }] },
        { steps: [shot, link, { ...shot2, type: 'application/pdf' }] },
        {},
      ]) {
        const res = await send(jane, 'cadence', bad);
        assert.equal(res.status, 400, JSON.stringify(bad).slice(0, 160));
      }
      assert.deepEqual((await snapshotOf(jane)).onboarding, {});
    });

    it('refuses an archived or unknown course, and a second send while one waits', async () => {
      const ada = await account(app, 'Ada', true);
      await ada.post('/api/admin/onboarding-courses/cadence/archive', { archived: true });
      const jane = await account(app, 'Jane');
      assert.equal((await send(jane, 'cadence')).status, 404);
      assert.equal((await jane.post('/api/me/learner/onboarding/nope', {})).status, 404);

      assert.equal((await send(jane, 'time-tracker')).status, 201);
      assert.equal((await send(jane, 'time-tracker')).status, 409);
    });

    it('serves a screenshot to its learner and admins only', async () => {
      const jane = await account(app, 'Jane');
      const claim = (await send(jane, 'time-tracker')).body.snapshot.onboarding['time-tracker'];
      const path = `${claim.id}/steps/add-entry/screenshot`;
      const own = await jane.get(`/api/me/learner/onboarding/${path}`);
      assert.equal(own.status, 200);
      assert.equal(own.headers['content-type'], 'image/png');
      assert.equal(own.headers['x-content-type-options'], 'nosniff');
      assert.deepEqual(own.body, PNG);

      const sam = await account(app, 'Sam');
      assert.equal((await sam.get(`/api/me/learner/onboarding/${path}`)).status, 404);
      assert.equal((await sam.get(`/api/admin/onboarding/${path}`)).status, 403);
      const ada = await account(app, 'Ada', true);
      assert.equal((await ada.get(`/api/admin/onboarding/${path}`)).status, 200);
    });
  });

  describe('review', () => {
    it('shows an admin every step’s proof beside its expected result', async () => {
      const jane = await account(app, 'Jane');
      await send(jane, 'code-capsules');
      const ada = await account(app, 'Ada', true);
      const [item] = (await queue(ada)).onboarding;
      assert.equal(item.learner.name, 'Jane Tester');
      assert.equal(item.courseTitle, 'Code Capsules');
      assert.deepEqual(item.steps, [
        {
          stepId: 'host-capsule',
          title: 'Host a capsule',
          expected: course('code-capsules').steps[0].expected,
          proof: { kind: 'link', url: 'https://cap.example.dev' },
        },
      ]);
    });

    it('pays the XP once on verify', async () => {
      const jane = await account(app, 'Jane');
      await send(jane, 'code-capsules');
      const ada = await account(app, 'Ada', true);
      const [item] = (await queue(ada)).onboarding;
      assert.equal((await ada.post(`/api/admin/onboarding/${item.id}/verify`, {})).status, 200);
      assert.equal((await ada.post(`/api/admin/onboarding/${item.id}/verify`, {})).status, 404);

      const s = await snapshotOf(jane);
      assert.equal(s.bonusXp, COMPANY_COURSE_XP);
      assert.deepEqual(s.companyDone, ['code-capsules']);
      assert.equal(s.onboarding['code-capsules'].status, 'verified');
      assert.equal(s.onboarding['code-capsules'].review.by, 'Ada Tester');
      // Verified is final.
      assert.equal((await send(jane, 'code-capsules')).status, 409);
      assert.equal((await queue(ada)).reviewedOnboarding[0].status, 'verified');
    });

    it('sends proof back with a note, and takes it again', async () => {
      const jane = await account(app, 'Jane');
      await send(jane, 'code-capsules');
      const ada = await account(app, 'Ada', true);
      const [item] = (await queue(ada)).onboarding;
      const url = `/api/admin/onboarding/${item.id}/reject`;
      assert.equal((await ada.post(url, {})).status, 400);
      assert.equal((await ada.post(url, { note: 'That page is a 404.' })).status, 200);

      const back = (await snapshotOf(jane)).onboarding['code-capsules'];
      assert.equal(back.status, 'rejected');
      assert.equal(back.review.note, 'That page is a 404.');
      assert.equal((await snapshotOf(jane)).bonusXp, 0);

      assert.equal((await send(jane, 'code-capsules')).status, 201);
      const again = (await snapshotOf(jane)).onboarding['code-capsules'];
      assert.equal(again.status, 'pending');
      assert.equal(again.history[0].note, 'That page is a 404.');
    });

    it('doesn’t let an admin review their own proof', async () => {
      const ada = await account(app, 'Ada', true);
      await send(ada, 'code-capsules');
      const [item] = (await queue(ada)).onboarding;
      assert.equal((await ada.post(`/api/admin/onboarding/${item.id}/verify`, {})).status, 403);
    });

    it('is for admins only', async () => {
      const jane = await account(app, 'Jane');
      await send(jane, 'code-capsules');
      const ada = await account(app, 'Ada', true);
      const [item] = (await queue(ada)).onboarding;
      assert.equal((await jane.post(`/api/admin/onboarding/${item.id}/verify`, {})).status, 403);
    });
  });

  describe('unlocking', () => {
    const sendAll = async (who: Account, ids = SEED_IDS) => {
      for (const id of ids) assert.equal((await send(who, id)).status, 201);
    };

    it('unlocks once every course is sent, and stays unlocked when one is sent back', async () => {
      const jane = await account(app, 'Jane');
      await sendAll(jane, SEED_IDS.slice(0, -1));
      assert.equal((await snapshotOf(jane)).companyOnboarded, false);
      await sendAll(jane, SEED_IDS.slice(-1));
      assert.equal((await snapshotOf(jane)).companyOnboarded, true);

      const ada = await account(app, 'Ada', true);
      const [item] = (await queue(ada)).onboarding;
      await ada.post(`/api/admin/onboarding/${item.id}/reject`, { note: 'Blurry.' });
      assert.equal((await snapshotOf(jane)).companyOnboarded, true);
    });

    it('stays unlocked when a course is added afterwards', async () => {
      const jane = await account(app, 'Jane');
      await sendAll(jane);
      const ada = await account(app, 'Ada', true);
      await ada.post('/api/admin/onboarding-courses', NEW_COURSE);
      assert.equal((await snapshotOf(jane)).companyOnboarded, true);
    });

    it('needs every active course, new ones included, and no archived ones', async () => {
      const ada = await account(app, 'Ada', true);
      const { course: added } = (await ada.post('/api/admin/onboarding-courses', NEW_COURSE)).body;
      await ada.post('/api/admin/onboarding-courses/cadence/archive', { archived: true });

      const jane = await account(app, 'Jane');
      await sendAll(
        jane,
        SEED_IDS.filter((id) => id !== 'cadence')
      );
      assert.equal((await snapshotOf(jane)).companyOnboarded, false);
      assert.equal((await send(jane, added.id, proofFor(added))).status, 201);
      assert.equal((await snapshotOf(jane)).companyOnboarded, true);
    });
  });
});
