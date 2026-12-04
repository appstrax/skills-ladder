import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';

import request from 'supertest';

import { buildApp } from './app';
import { config } from './config';
import { pool, query } from './db';
import { migrate } from './migrate';

const ORIGIN = config.publicOrigin;
const HIGH = { signupLimit: 1000, signupEmailLimit: 1000, loginLimit: 1000, globalLimit: 10_000 };
// Hashing is not under test here; a fast fake keeps the suite quick.
const app = buildApp({ ...HIGH, deps: { hashPassword: async (p) => `fake:${p}` } });

/** Signs up a user and returns a cookie-keeping client with CSRF-aware helpers. */
async function signUp(first: string, last = 'Tester') {
  const agent = request.agent(app);
  const { body: csrf } = await agent.get('/api/auth/csrf');
  const token = csrf.token as string;
  const send = (method: 'post' | 'delete', url: string, data?: unknown, withCsrf = true) => {
    let r = agent[method](url).set('Origin', ORIGIN);
    if (withCsrf) r = r.set('X-CSRF-Token', token);
    return r.send(data as object);
  };
  const handle = first.toLowerCase();
  const res = await send('post', '/api/auth/signup', {
    firstName: first,
    lastName: last,
    username: `${handle}_t`,
    email: `${handle}@appstrax.tech`,
    password: 'x7#Qm2!vLp9z',
  });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return {
    id: res.body.user.id as number,
    get: (url: string) => agent.get(url),
    post: (url: string, data?: unknown, withCsrf = true) => send('post', url, data, withCsrf),
    del: (url: string) => send('delete', url),
  };
}

type Client = Awaited<ReturnType<typeof signUp>>;

async function offer(c: Client, kind: 'path' | 'topic', area: string): Promise<number> {
  const res = await c.post('/api/mentors/profile', {
    kind,
    area,
    bio: `I can help with ${area}, ask me anything.`,
  });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body.id as number;
}

const notificationsOf = async (c: Client) =>
  (await c.get('/api/notifications')).body.notifications as {
    title: string;
    link: string;
    unread: boolean;
    id: number;
  }[];

describe('mentors API', () => {
  before(async () => {
    assert.match(config.db.name, /_test$/);
    await migrate();
  });

  beforeEach(async () => {
    // Everything else cascades from users.
    await query('DELETE FROM users');
  });

  after(async () => {
    await pool.end();
  });

  it('needs a session, and CSRF for changes', async () => {
    assert.equal((await request(app).get('/api/mentors')).status, 401);
    assert.equal((await request(app).get('/api/notifications')).status, 401);
    const rowan = await signUp('Rowan');
    const res = await rowan.post(
      '/api/mentors/profile',
      { kind: 'topic', area: 'Kubernetes', bio: 'Long enough bio here.' },
      false
    );
    assert.equal(res.status, 403);
  });

  it('lists mentors who opted in, filtered by kind, without emails', async () => {
    const johan = await signUp('Johan');
    const lerato = await signUp('Lerato');
    await offer(johan, 'path', 'platform-engineering');
    await offer(lerato, 'topic', 'Kubernetes');

    const all = (await johan.get('/api/mentors')).body.mentors;
    assert.equal(all.length, 2);
    assert.ok(!JSON.stringify(all).includes('@'));
    const topics = (await johan.get('/api/mentors?kind=topic')).body.mentors;
    assert.deepEqual(
      topics.map((m: { firstName: string; area: string }) => [m.firstName, m.area]),
      [['Lerato', 'Kubernetes']]
    );
  });

  it('rejects invalid mentor profiles', async () => {
    const rowan = await signUp('Rowan');
    const res = await rowan.post('/api/mentors/profile', {
      kind: 'topic',
      area: 'Cooking',
      bio: 'x',
    });
    assert.equal(res.status, 400);
    assert.ok(res.body.errors.area && res.body.errors.bio);

    // Path areas must be real career paths, not just slug-shaped.
    const fake = await rowan.post('/api/mentors/profile', {
      kind: 'path',
      area: 'made-up-path',
      bio: 'A perfectly fine bio.',
    });
    assert.equal(fake.status, 400);
    assert.ok(fake.body.errors.area);
  });

  it('chooses a path mentor on your path only, replaces the old one and notifies the mentor', async () => {
    const rowan = await signUp('Rowan', 'Strydom');
    const johan = await signUp('Johan');
    const thabo = await signUp('Thabo');
    const sipho = await signUp('Sipho');
    const johanP = await offer(johan, 'path', 'platform-engineering');
    const thaboP = await offer(thabo, 'path', 'platform-engineering');
    const siphoP = await offer(sipho, 'path', 'cloud-operations');

    const wrong = await rowan.post('/api/mentors/choices', {
      mentorProfileId: siphoP,
      pathId: 'platform-engineering',
    });
    assert.equal(wrong.status, 400);

    const first = await rowan.post('/api/mentors/choices', {
      mentorProfileId: johanP,
      pathId: 'platform-engineering',
    });
    assert.equal(first.status, 201);
    const again = await rowan.post('/api/mentors/choices', {
      mentorProfileId: johanP,
      pathId: 'platform-engineering',
    });
    assert.equal(again.status, 409);

    const [note] = await notificationsOf(johan);
    assert.equal(note.title, 'Rowan Strydom picked you as their path mentor');
    assert.equal(note.link, '/mentors?tab=inbox');
    assert.equal(note.unread, true);

    await rowan.post('/api/mentors/choices', {
      mentorProfileId: thaboP,
      pathId: 'platform-engineering',
    });
    const mine = (await rowan.get('/api/mentors/mine')).body;
    assert.deepEqual(
      mine.choices.map((c: { mentor: { firstName: string } }) => c.mentor.firstName),
      ['Thabo']
    );
  });

  it('caps topic mentors at three and blocks choosing yourself', async () => {
    const rowan = await signUp('Rowan');
    const own = await offer(rowan, 'topic', 'Docker');
    assert.equal((await rowan.post('/api/mentors/choices', { mentorProfileId: own })).status, 400);

    const topics = ['Kubernetes', 'Terraform', 'Threat modelling', 'Code Capsules'];
    const ids: number[] = [];
    for (const [i, topic] of topics.entries()) {
      ids.push(await offer(await signUp(`Mentor${'abcd'[i]}`), 'topic', topic));
    }
    for (const id of ids.slice(0, 3)) {
      assert.equal((await rowan.post('/api/mentors/choices', { mentorProfileId: id })).status, 201);
    }
    const fourth = await rowan.post('/api/mentors/choices', { mentorProfileId: ids[3] });
    assert.equal(fourth.status, 409);

    // Dropping one frees a slot.
    const mine = (await rowan.get('/api/mentors/mine')).body;
    assert.equal((await rowan.del(`/api/mentors/choices/${mine.choices[0].id}`)).status, 204);
    assert.equal(
      (await rowan.post('/api/mentors/choices', { mentorProfileId: ids[3] })).status,
      201
    );
  });

  it('lets the mentor accept, and tells the mentee', async () => {
    const rowan = await signUp('Rowan');
    const johan = await signUp('Johan', 'Pretorius');
    const p = await offer(johan, 'path', 'platform-engineering');
    await rowan.post('/api/mentors/choices', {
      mentorProfileId: p,
      pathId: 'platform-engineering',
    });

    const inbox = (await johan.get('/api/mentors/inbox')).body;
    assert.equal(inbox.requests.length, 1);
    assert.equal(inbox.requests[0].status, 'pending');
    // Only the mentor can respond.
    assert.equal(
      (await rowan.post(`/api/mentors/choices/${inbox.requests[0].id}/respond`, { accept: true }))
        .status,
      404
    );
    assert.equal(
      (await johan.post(`/api/mentors/choices/${inbox.requests[0].id}/respond`, { accept: true }))
        .status,
      204
    );
    const [note] = await notificationsOf(rowan);
    assert.equal(note.title, 'Johan Pretorius accepted your mentor request');
    const mine = (await rowan.get('/api/mentors/mine')).body;
    assert.equal(mine.choices[0].status, 'accepted');
  });

  it('asks about a build, answers, and notifies both sides', async () => {
    const rowan = await signUp('Rowan', 'Strydom');
    const johan = await signUp('Johan', 'Pretorius');
    const [{ insertId }] = (await pool.execute(
      'INSERT INTO builds (user_id, title, context) VALUES (?, ?, ?)',
      [johan.id, 'Self-healing deploy pipeline', 'Daily challenge']
    )) as unknown as [{ insertId: number }];

    const builds = (await rowan.get('/api/mentors/builds')).body.builds;
    assert.equal(builds[0].by.firstName, 'Johan');

    const short = await rowan.post('/api/mentors/questions', { toUserId: johan.id, body: 'hi' });
    assert.equal(short.status, 400);
    const asked = await rowan.post('/api/mentors/questions', {
      toUserId: johan.id,
      buildId: insertId,
      body: 'How did you decide when to retry and when to roll back?',
    });
    assert.equal(asked.status, 201);

    const [toJohan] = await notificationsOf(johan);
    assert.equal(toJohan.title, 'Rowan Strydom asked about Self-healing deploy pipeline');

    const answer = await johan.post(`/api/mentors/questions/${asked.body.id}/answer`, {
      answer: 'Retry twice on infra errors, roll back on failing health checks.',
    });
    assert.equal(answer.status, 204);
    const [toRowan] = await notificationsOf(rowan);
    assert.equal(toRowan.title, 'Johan Pretorius answered your question');
    const mine = (await rowan.get('/api/mentors/inbox')).body;
    assert.match(mine.asked[0].answer, /roll back/);

    // A question that is not about a build reads as a plain question.
    const general = await rowan.post('/api/mentors/questions', {
      toUserId: johan.id,
      body: 'Where should I start with rung two?',
    });
    assert.equal(general.status, 201);
    const [latest] = await notificationsOf(johan);
    assert.equal(latest.title, 'Rowan Strydom sent you a question');

    // Another user cannot answer it.
    const other = await signUp('Other');
    assert.equal(
      (
        await other.post(`/api/mentors/questions/${asked.body.id}/answer`, {
          answer: 'Not mine to answer',
        })
      ).status,
      404
    );
  });

  it('recommends a colleague, who is told and can opt in from the link', async () => {
    const rowan = await signUp('Rowan', 'Strydom');
    const lerato = await signUp('Lerato', 'Dlamini');

    const people = (await rowan.get('/api/users/search?q=ler')).body.people;
    assert.deepEqual(people, [
      { id: lerato.id, firstName: 'Lerato', lastName: 'Dlamini', initials: 'LD' },
    ]);
    assert.deepEqual((await rowan.get('/api/users/search?q=rowan')).body.people, []);

    const res = await rowan.post('/api/mentors/recommendations', {
      toUserId: lerato.id,
      kind: 'topic',
      area: 'Kubernetes',
      note: 'You explain pods better than anyone.',
    });
    assert.equal(res.status, 201);
    const [note] = await notificationsOf(lerato);
    assert.equal(note.title, "Rowan Strydom thinks you'd be a great Kubernetes mentor");
    assert.equal(note.link, '/mentors?tab=become&kind=topic&area=Kubernetes');

    await offer(lerato, 'topic', 'Kubernetes');
    const [thanks] = await notificationsOf(rowan);
    assert.equal(thanks.title, 'Lerato Dlamini is now a Kubernetes mentor');
    assert.deepEqual((await lerato.get('/api/mentors/mine')).body.recommendations, []);
  });

  it('cannot accept a request the mentee already ended', async () => {
    const rowan = await signUp('Rowan');
    const johan = await signUp('Johan', 'Pretorius');
    const p = await offer(johan, 'path', 'platform-engineering');
    const chose = await rowan.post('/api/mentors/choices', {
      mentorProfileId: p,
      pathId: 'platform-engineering',
    });
    assert.equal((await rowan.del(`/api/mentors/choices/${chose.body.id}`)).status, 204);
    const respond = await johan.post(`/api/mentors/choices/${chose.body.id}/respond`, {
      accept: true,
    });
    assert.equal(respond.status, 404);
    assert.deepEqual((await rowan.get('/api/mentors/mine')).body.choices, []);
  });

  it('handles two choose requests at once without a server error', async () => {
    const rowan = await signUp('Rowan');
    const lerato = await signUp('Lerato');
    const pieter = await signUp('Pieter');
    const a = await offer(lerato, 'topic', 'Kubernetes');
    const b = await offer(pieter, 'topic', 'Terraform');
    const results = await Promise.all([
      rowan.post('/api/mentors/choices', { mentorProfileId: a }),
      rowan.post('/api/mentors/choices', { mentorProfileId: b }),
      rowan.post('/api/mentors/choices', { mentorProfileId: a }),
    ]);
    const statuses = results.map((r) => r.status).sort();
    assert.deepEqual(statuses, [201, 201, 409]);
    assert.equal((await rowan.get('/api/mentors/mine')).body.choices.length, 2);
  });

  it('lets two people pick each other at the same moment', async () => {
    const lerato = await signUp('Lerato');
    const pieter = await signUp('Pieter');
    const a = await offer(lerato, 'topic', 'Kubernetes');
    const b = await offer(pieter, 'topic', 'Terraform');
    for (let i = 0; i < 5; i++) {
      const [one, two] = await Promise.all([
        pieter.post('/api/mentors/choices', { mentorProfileId: a }),
        lerato.post('/api/mentors/choices', { mentorProfileId: b }),
      ]);
      assert.deepEqual([one.status, two.status], [201, 201]);
      await query('DELETE FROM mentor_choices');
    }
  });

  it('does not let a choice land on a profile that was just removed', async () => {
    const rowan = await signUp('Rowan');
    const lerato = await signUp('Lerato');
    const p = await offer(lerato, 'topic', 'Kubernetes');
    const [chose] = await Promise.all([
      rowan.post('/api/mentors/choices', { mentorProfileId: p }),
      lerato.del(`/api/mentors/profile/${p}`),
    ]);
    const active = (await rowan.get('/api/mentors/mine')).body.choices;
    // Either the choice was refused, or it landed first and the removal ended it.
    assert.ok(chose.status === 404 || chose.status === 201);
    assert.deepEqual(active, []);
  });

  it('keeps answers final, so a second answer is refused and not notified', async () => {
    const rowan = await signUp('Rowan', 'Strydom');
    const johan = await signUp('Johan', 'Pretorius');
    const asked = await rowan.post('/api/mentors/questions', {
      toUserId: johan.id,
      body: 'Where should I start?',
    });
    const url = `/api/mentors/questions/${asked.body.id}/answer`;
    assert.equal((await johan.post(url, { answer: 'Start with rung one.' })).status, 204);
    const again = await johan.post(url, { answer: 'Actually, rung two.' });
    assert.equal(again.status, 409);
    const asked2 = (await rowan.get('/api/mentors/inbox')).body.asked[0];
    assert.equal(asked2.answer, 'Start with rung one.');
    const answered = (await notificationsOf(rowan)).filter((n) => /answered/.test(n.title));
    assert.equal(answered.length, 1);
  });

  it('does not repeat a recommendation or suggest an area they already mentor', async () => {
    const rowan = await signUp('Rowan', 'Strydom');
    const lerato = await signUp('Lerato', 'Dlamini');
    const rec = (area: string) =>
      rowan.post('/api/mentors/recommendations', {
        toUserId: lerato.id,
        kind: 'topic',
        area,
        note: '',
      });
    const pair = await Promise.all([rec('Kubernetes'), rec('Kubernetes')]);
    assert.deepEqual(pair.map((r) => r.status).sort(), [201, 409]);
    assert.equal((await rec('Kubernetes')).status, 409);
    await offer(lerato, 'topic', 'Terraform');
    assert.equal((await rec('Terraform')).status, 409);

    const nudges = (await notificationsOf(lerato)).filter((n) => /great/.test(n.title));
    assert.equal(nudges.length, 1);

    // Opting in and being recommended for the same area at once never leaves an open nudge
    // (whichever wins, the recommendation ends up accepted or refused).
    await Promise.all([offer(lerato, 'topic', 'Docker'), rec('Docker')]);
    const open = (await lerato.get('/api/mentors/mine')).body.recommendations as { area: string }[];
    assert.deepEqual(
      open.map((r) => r.area),
      ['Kubernetes']
    );
  });

  it('marks notifications read one at a time or all at once, only your own', async () => {
    const rowan = await signUp('Rowan');
    const johan = await signUp('Johan');
    await rowan.post('/api/mentors/questions', { toUserId: johan.id, body: 'First question here' });
    await rowan.post('/api/mentors/questions', {
      toUserId: johan.id,
      body: 'Second question here',
    });
    const [a, b] = await notificationsOf(johan);

    assert.equal((await rowan.post(`/api/notifications/${a.id}/read`)).status, 204);
    assert.equal((await notificationsOf(johan))[0].unread, true, "someone else's read is ignored");

    await johan.post(`/api/notifications/${a.id}/read`);
    const after1 = await notificationsOf(johan);
    assert.deepEqual(
      after1.map((n) => n.unread),
      [false, true]
    );
    assert.equal(b.unread, true);
    await johan.post('/api/notifications/read-all');
    assert.ok((await notificationsOf(johan)).every((n) => !n.unread));
  });
});
