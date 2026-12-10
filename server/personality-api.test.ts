import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';

import request from 'supertest';

import { buildApp } from './app';
import { config } from './config';
import { pool, query } from './db';
import { migrate } from './migrate';
import { checkAnswers, forgetQuestions, toResult } from './personality';

const ORIGIN = config.publicOrigin;
const HIGH = { signupLimit: 1000, signupEmailLimit: 1000, loginLimit: 1000, globalLimit: 10_000 };
const FAST = {
  hashPassword: async (p: string) => `plain:${p}`,
  verifyPassword: async (hash: string, p: string) => hash === `plain:${p}`,
  verifyAgainstDummy: async () => {},
};
const answers = (value = 3) =>
  Object.fromEntries(Array.from({ length: 32 }, (_, i) => [String(i + 1), value]));

describe('personality scoring rules', () => {
  it('accepts exactly 32 answers of 1 to 5', () => {
    assert.deepEqual(checkAnswers({ answers: answers(4) }), answers(4));
    assert.equal(checkAnswers({ answers: { ...answers(), '32': 6 } }), null);
    assert.equal(checkAnswers({ answers: { ...answers(), '5': 2.5 } }), null);
    assert.equal(checkAnswers({ answers: { ...answers(), '33': 3 } }), null);
    assert.equal(checkAnswers({ answers: { '1': 3 } }), null);
    assert.equal(checkAnswers(null), null);
  });

  it('flips only a scale that was close to 50/50', () => {
    const clear = { E: 90, I: 10, N: 80, S: 20, F: 85, T: 15, P: 70, J: 30 };
    assert.deepEqual(toResult('ENFP', clear), { code: 'ENFP', closeCode: null });
    assert.deepEqual(toResult('ENFP', { ...clear, P: 54, J: 46 }), {
      code: 'ENFP',
      closeCode: 'ENFJ',
    });
    assert.throws(() => toResult('XXXX', clear));
  });

  it('flips the closest scale, and the first one when several are equally close', () => {
    const even = { E: 50, I: 50, N: 50, S: 50, F: 50, T: 50, P: 50, J: 50 };
    assert.equal(toResult('ENFP', even).closeCode, 'INFP');
    const uneven = { E: 60, I: 40, N: 56, S: 44, F: 52, T: 48, P: 58, J: 42 };
    assert.equal(toResult('ENFP', uneven).closeCode, 'ENTP'); // F/T is the closest to 50
  });
});

describe('personality API', () => {
  let app: ReturnType<typeof buildApp>;
  const realFetch = globalThis.fetch;
  let calls: { url: string; body?: string }[] = [];

  before(async () => {
    assert.match(config.db.name, /_test$/);
    await migrate();
    app = buildApp({ ...HIGH, deps: FAST });
  });

  beforeEach(async () => {
    await query('DELETE FROM sessions');
    await query('DELETE FROM users');
    calls = [];
    forgetQuestions();
  });

  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  after(async () => {
    await pool.end();
  });

  async function signedIn() {
    const agent = request.agent(app);
    const { body: csrf } = await agent.get('/api/auth/csrf');
    await agent
      .post('/api/auth/signup')
      .set('Origin', ORIGIN)
      .set('X-CSRF-Token', csrf.token)
      .send({
        firstName: 'Jane',
        lastName: 'Tester',
        username: 'jane',
        email: 'jane@appstrax.tech',
        password: 'x7#Qm2!vLp9z',
      })
      .expect(201);
    return {
      get: (u: string) => agent.get(u),
      post: (u: string, d: object) =>
        agent.post(u).set('Origin', ORIGIN).set('X-CSRF-Token', csrf.token).send(d),
    };
  }

  function stub(reply: (url: string) => Response) {
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      calls.push({ url, body: init?.body as string | undefined });
      return reply(url);
    }) as typeof fetch;
  }

  it('refuses visitors', async () => {
    assert.equal((await request(app).get('/api/me/personality/questions')).status, 401);
  });

  it('passes the questions through', async () => {
    const questions = Array.from({ length: 32 }, (_, i) => ({
      id: i + 1,
      dimension: 'JP',
      leftTrait: 'L',
      rightTrait: 'R',
    }));
    stub(() => Response.json({ totalQuestions: 32, questions }));
    const { body } = await (await signedIn()).get('/api/me/personality/questions').expect(200);
    assert.equal(body.questions.length, 32);
    assert.deepEqual(body.questions[0], { id: 1, leftTrait: 'L', rightTrait: 'R' });
  });

  it('scores answers without letting OpenJung save them', async () => {
    stub(() =>
      Response.json({
        result: {
          type: 'INTJ',
          percentages: { I: 80, E: 20, N: 70, S: 30, T: 90, F: 10, J: 52, P: 48 },
        },
      })
    );
    const jane = await signedIn();
    const { body } = await jane
      .post('/api/me/personality/calculate', { answers: answers() })
      .expect(200);
    assert.deepEqual(body.personality, { code: 'INTJ', closeCode: 'INTP' });
    assert.equal(JSON.parse(calls[0].body!).save, false);
  });

  it('rejects incomplete answers before calling OpenJung', async () => {
    stub(() => Response.json({}));
    const jane = await signedIn();
    await jane.post('/api/me/personality/calculate', { answers: { '1': 3 } }).expect(400);
    assert.equal(calls.length, 0);
  });

  it('refuses a visitor who tries to score a test', async () => {
    assert.equal((await request(app).post('/api/me/personality/calculate').send({})).status, 401);
  });

  it('answers 502 when OpenJung sends questions with repeated ids', async () => {
    const questions = Array.from({ length: 32 }, () => ({
      id: 1,
      leftTrait: 'L',
      rightTrait: 'R',
    }));
    stub(() => Response.json({ questions }));
    await (await signedIn()).get('/api/me/personality/questions').expect(502);
  });

  it('answers 502 when OpenJung is down', async () => {
    stub(() => new Response('nope', { status: 503 }));
    const jane = await signedIn();
    const res = await jane
      .post('/api/me/personality/calculate', { answers: answers() })
      .expect(502);
    assert.match(res.body.errors.form, /unavailable/);
  });
});
