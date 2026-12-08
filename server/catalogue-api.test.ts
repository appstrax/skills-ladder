import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';

import request from 'supertest';

import type { Catalogue, StoredLadder } from '@shared/catalogue';
import { SEED_COURSES, SEED_LADDERS } from '@shared/seed-catalogue';

import { buildApp } from './app';
import { seedCatalogue } from './catalogue';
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

/** Back to the default catalogue, so every test (and the other test files) starts the same. */
async function resetCatalogue(): Promise<void> {
  for (const table of [
    'path_milestones',
    'path_rung_courses',
    'path_rungs',
    'path_categories',
    'career_paths',
    'courses',
    'course_categories',
  ]) {
    await query(`DELETE FROM ${table}`);
  }
  await seedCatalogue();
}

async function account(app: ReturnType<typeof buildApp>, first: string, admin = false) {
  const agent = request.agent(app);
  const { body: csrf } = await agent.get('/api/auth/csrf');
  const send = (method: 'post' | 'put', url: string, data?: object) =>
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
    /** Signed in, but sends no CSRF token: what a forged cross-site request would look like. */
    forgedPut: (url: string, data?: object) => agent.put(url).set('Origin', ORIGIN).send(data),
  };
}

const PATH = SEED_LADDERS.find((p) => p.id === 'customer-rollout')!;
/** A ladder to compare: its categories are a set, in no particular order. */
/** A ladder's content, leaving out the save counter. */
const comparable = (p: StoredLadder | undefined) =>
  p && { ...p, version: undefined, categoryIds: [...p.categoryIds].sort() };
const NEW_COURSE = {
  title: 'Writing runbooks',
  categoryId: SEED_COURSES[0].categoryId,
  weight: 4,
  provider: 'Udemy',
  link: 'https://udemy.com/runbooks',
  description: 'How to write runbooks people follow.',
  price: 1200,
  hours: '3h',
  lessons: 9,
  certificate: true,
};

describe('catalogue API', () => {
  let app: ReturnType<typeof buildApp>;

  before(async () => {
    assert.match(config.db.name, /_test$/);
    await migrate();
    app = buildApp({ ...HIGH, deps: FAST });
  });

  beforeEach(async () => {
    await query('DELETE FROM sessions');
    await query('DELETE FROM users');
    await resetCatalogue();
  });

  after(async () => {
    await resetCatalogue();
    await pool.end();
  });

  it('serves the default catalogue to signed-in people only', async () => {
    assert.equal((await request(app).get('/api/catalogue')).status, 401);
    const jane = await account(app, 'Jane');
    const body: Catalogue = (await jane.get('/api/catalogue')).body;
    assert.equal(body.courses.length, SEED_COURSES.length);
    assert.deepEqual(
      body.paths.map((p) => p.id),
      SEED_LADDERS.map((p) => p.id)
    );
    assert.deepEqual(comparable(body.paths.find((p) => p.id === PATH.id)), comparable(PATH));
  });

  it('seeds an empty catalogue only once', async () => {
    assert.equal(await seedCatalogue(), false);
  });

  describe('saving a ladder', () => {
    /** Saves over the ladder as it is now, so each save is made from the current version. */
    const save = async (
      who: Awaited<ReturnType<typeof account>>,
      ladder: Partial<StoredLadder>
    ) => {
      const now: Catalogue = (await who.get('/api/catalogue')).body;
      const current = now.paths.find((p) => p.id === PATH.id)!;
      return who.put(`/api/admin/paths/${PATH.id}`, {
        ...PATH,
        version: current.version,
        ...ladder,
      });
    };

    // Two admins (or two tabs) editing the same path: the later save mustn't silently undo the
    // earlier one.
    it('refuses a save made from an older copy of the ladder', async () => {
      const ada = await account(app, 'Ada', true);
      const base: StoredLadder = (await ada.get('/api/catalogue')).body.paths.find(
        (p: StoredLadder) => p.id === PATH.id
      );
      const first = await ada.put(`/api/admin/paths/${PATH.id}`, {
        ...base,
        rungs: [...base.rungs, { name: 'Mentoring', tagline: '', courseIds: [] }],
      });
      assert.equal(first.status, 200);

      const stale = await ada.put(`/api/admin/paths/${PATH.id}`, { ...base, rungs: base.rungs });
      assert.equal(stale.status, 409);
      assert.match(stale.body.errors.form, /changed/i);
      const now: Catalogue = (await ada.get('/api/catalogue')).body;
      assert.equal(now.paths.find((p) => p.id === PATH.id)!.rungs.at(-1)!.name, 'Mentoring');

      const unversioned = { ...base };
      delete unversioned.version;
      assert.equal((await ada.put(`/api/admin/paths/${PATH.id}`, unversioned)).status, 400);
    });

    it('is for admins only', async () => {
      const jane = await account(app, 'Jane');
      assert.equal((await save(jane, {})).status, 403);
    });

    it('needs the CSRF token, even from a signed-in admin', async () => {
      const ada = await account(app, 'Ada', true);
      const current: Catalogue = (await ada.get('/api/catalogue')).body;
      const base = current.paths.find((p) => p.id === PATH.id)!;
      const res = await ada.forgedPut(`/api/admin/paths/${PATH.id}`, { ...base, rungs: [] });
      assert.equal(res.status, 403);
      const after: Catalogue = (await ada.get('/api/catalogue')).body;
      assert.equal(after.paths.find((p) => p.id === PATH.id)!.version, base.version);
    });

    it('adds a rung, even an empty one, and removes one, moving stages with their rungs', async () => {
      const ada = await account(app, 'Ada', true);
      const added = await save(ada, {
        rungs: [
          ...PATH.rungs,
          { name: 'Mentoring', tagline: 'Teach the next climbers', courseIds: [] },
        ],
      });
      assert.equal(added.status, 200);
      const saved = (added.body as Catalogue).paths.find((p) => p.id === PATH.id)!;
      assert.equal(saved.rungs.length, PATH.rungs.length + 1);
      assert.deepEqual(saved.rungs.at(-1), {
        name: 'Mentoring',
        tagline: 'Teach the next climbers',
        courseIds: [],
      });
      assert.equal(saved.people.length, saved.rungs.length);

      // Remove the new rung again: four rungs is fine too.
      const fewer = await save(ada, { rungs: PATH.rungs.slice(0, 4), milestones: [] });
      const four = (fewer.body as Catalogue).paths.find((p) => p.id === PATH.id)!;
      assert.equal(four.rungs.length, 4);
      assert.deepEqual(four.milestones, []);
    });

    // The seed has no career stages: admins add their own, and courses to any rung.
    it('adds a career stage after Junior and a course to Senior', async () => {
      const ada = await account(app, 'Ada', true);
      assert.deepEqual(PATH.milestones, []);
      const extra = SEED_COURSES.find((c) => !PATH.rungs.some((r) => r.courseIds.includes(c.id)))!;
      const stage = { id: `${PATH.id}.stage-0`, title: 'Rollout Engineer', afterRung: 1, xp: 250 };
      const res = await save(ada, {
        milestones: [stage],
        rungs: PATH.rungs.map((r, i) =>
          i === 3 ? { ...r, courseIds: [...r.courseIds, extra.id] } : r
        ),
      });
      assert.equal(res.status, 200);
      const saved = (res.body as Catalogue).paths.find((p) => p.id === PATH.id)!;
      assert.deepEqual(saved.milestones, [stage]);
      assert.deepEqual(saved.rungs[3].courseIds.at(-1), extra.id);
    });

    it('refuses ladders that would break the path', async () => {
      const ada = await account(app, 'Ada', true);
      const twice = PATH.rungs[0].courseIds[0];
      const cases: [Partial<StoredLadder>, RegExp][] = [
        [{ rungs: [] }, /between 1 and/],
        [{ rungs: [{ name: ' ', tagline: '', courseIds: [] }] }, /needs a name/],
        [
          {
            rungs: [
              { name: 'A', tagline: '', courseIds: [twice] },
              { name: 'B', tagline: '', courseIds: [twice] },
            ],
            milestones: [],
          },
          /only be on a path once/,
        ],
        [
          { rungs: [{ name: 'A', tagline: '', courseIds: ['no.such'] }], milestones: [] },
          /catalogue/,
        ],
        [
          { milestones: [{ id: 'security.stage-0', title: 'X', afterRung: 0, xp: 1 }] },
          /Invalid career stage/,
        ],
        [
          { milestones: [{ id: `${PATH.id}.stage-9`, title: 'X', afterRung: 99, xp: 1 }] },
          /after one of the rungs/,
        ],
      ];
      for (const [ladder, message] of cases) {
        const res = await save(ada, ladder);
        assert.equal(res.status, 400, String(message));
        assert.match(res.body.errors.form, message);
      }
      const still = (await ada.get('/api/catalogue')).body as Catalogue;
      assert.deepEqual(comparable(still.paths.find((p) => p.id === PATH.id)), comparable(PATH));
    });

    it('answers 404 for a path that doesn’t exist', async () => {
      const ada = await account(app, 'Ada', true);
      assert.equal((await ada.put('/api/admin/paths/nowhere', PATH)).status, 404);
    });
  });

  describe('courses and categories', () => {
    it('adds, edits and archives a course, for admins only', async () => {
      const jane = await account(app, 'Jane');
      const ada = await account(app, 'Ada', true);
      assert.equal((await jane.post('/api/admin/courses', NEW_COURSE)).status, 403);

      const added = await ada.post('/api/admin/courses', NEW_COURSE);
      assert.equal(added.status, 201);
      const id = added.body.course.id;
      assert.deepEqual(added.body.course, { ...NEW_COURSE, id, archived: false });

      await ada.put(`/api/admin/courses/${id}`, { ...NEW_COURSE, weight: 6 });
      await ada.post(`/api/admin/courses/${id}/archive`, { archived: true });
      const course = ((await ada.get('/api/catalogue')).body as Catalogue).courses.find(
        (c) => c.id === id
      );
      assert.equal(course?.weight, 6);
      assert.equal(course?.archived, true);
    });

    it('refuses bad courses', async () => {
      const ada = await account(app, 'Ada', true);
      for (const bad of [
        { ...NEW_COURSE, title: '' },
        { ...NEW_COURSE, weight: 11 },
        { ...NEW_COURSE, categoryId: 'nope' },
        { ...NEW_COURSE, link: 'javascript:alert(1)' },
      ]) {
        assert.equal((await ada.post('/api/admin/courses', bad)).status, 400);
      }
    });

    it('adds a category once, whatever the letter case', async () => {
      const ada = await account(app, 'Ada', true);
      const first = await ada.post('/api/admin/categories', { name: 'Site Reliability' });
      const again = await ada.post('/api/admin/categories', { name: 'site reliability' });
      assert.equal(first.status, 201);
      assert.deepEqual(again.body.category, first.body.category);
    });
  });
});
