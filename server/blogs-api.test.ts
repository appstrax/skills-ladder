import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';

import request from 'supertest';

import { buildApp } from './app';
import { config } from './config';
import { pool, query } from './db';
import { migrate } from './migrate';

const ORIGIN = config.publicOrigin;
const HIGH = { signupLimit: 1000, signupEmailLimit: 1000, loginLimit: 1000, globalLimit: 10_000 };
const app = buildApp({ ...HIGH, deps: { hashPassword: async (p) => `fake:${p}` } });

/** Signs up a user and returns a cookie-keeping client with CSRF-aware helpers. */
async function signUp(first: string, last = 'Writer') {
  const agent = request.agent(app);
  const { body: csrf } = await agent.get('/api/auth/csrf');
  const token = csrf.token as string;
  const send = (method: 'post' | 'put' | 'delete', url: string, data?: unknown, withCsrf = true) => {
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
    put: (url: string, data?: unknown) => send('put', url, data),
    del: (url: string) => send('delete', url),
  };
}

type Client = Awaited<ReturnType<typeof signUp>>;

const BLOG = {
  title: 'What I learned from my first rollout',
  html: '<h2>Start small</h2><p>Roll out <strong>one</strong> namespace first and keep notes.</p>',
  tags: ['tips', '#Kubernetes'],
  level: 3,
  pathName: 'Customer Rollout',
};

async function write(c: Client, over: Record<string, unknown> = {}) {
  const res = await c.post('/api/blogs', { ...BLOG, ...over });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body as { id: number };
}

describe('blogs API', () => {
  before(async () => {
    assert.match(config.db.name, /_test$/);
    await migrate();
  });

  beforeEach(async () => {
    await query('DELETE FROM users'); // blogs cascade from users
  });

  after(async () => {
    await pool.end();
  });

  it('needs a signed-in user', async () => {
    assert.equal((await request(app).get('/api/blogs')).status, 401);
  });

  it('publishes a blog, cleans its HTML and lists it for everyone', async () => {
    const ada = await signUp('Ada');
    const bob = await signUp('Bob');
    const res = await ada.post('/api/blogs', {
      ...BLOG,
      html: `${BLOG.html}<script>alert(1)</script><img src="x" onerror="x()"><a href="javascript:alert(1)">bad</a>`,
    });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal(res.body.title, BLOG.title);
    assert.equal(res.body.html, `${BLOG.html}bad`);
    assert.match(res.body.body, /^Start small Roll out one namespace first and keep notes\. bad$/);
    assert.deepEqual(res.body.tags, ['Tips', 'Kubernetes']);
    assert.equal(res.body.author.name, 'Ada Writer');
    assert.equal(res.body.author.initials, 'AW');
    assert.equal(res.body.author.level, 3);

    const list = (await bob.get('/api/blogs')).body.blogs as { id: number; author: { id: number } }[];
    assert.equal(list.length, 1);
    assert.equal(list[0]!.id, res.body.id);
    assert.equal(list[0]!.author.id, ada.id);

    // The list is light: plain text only. The one blog carries its formatted text.
    const [first] = (await bob.get('/api/blogs')).body.blogs as { html: unknown; body: string }[];
    assert.equal(first!.html, null);
    assert.equal(first!.body, res.body.body);
    const full = await bob.get(`/api/blogs/${res.body.id}`);
    assert.equal(full.status, 200);
    assert.equal(full.body.html, `${BLOG.html}bad`);
    assert.equal((await bob.get('/api/blogs/999999')).status, 404);
  });

  it('rejects a short title, a short body and a bad label list', async () => {
    const ada = await signUp('Ada');
    assert.equal((await ada.post('/api/blogs', { ...BLOG, title: 'Hi' })).body.errors.title.length > 0, true);
    assert.ok((await ada.post('/api/blogs', { ...BLOG, html: '<p>Hi</p>' })).body.errors.html);
    assert.ok((await ada.post('/api/blogs', { ...BLOG, html: '<img src="data:image/png;base64,AAAA">' })).body.errors.html);
    assert.ok((await ada.post('/api/blogs', { ...BLOG, tags: ['a', 'b', 'c', 'd', 'e', 'f'] })).body.errors.tags);
    assert.ok((await ada.post('/api/blogs', { ...BLOG, tags: ['x'.repeat(31)] })).body.errors.tags);
    assert.equal((await ada.get('/api/blogs')).body.blogs.length, 0);
  });

  it('refuses a blog with more than the allowed text', async () => {
    const ada = await signUp('Ada');
    const res = await ada.post('/api/blogs', { ...BLOG, html: `<p>${'word '.repeat(2100)}</p>` });
    assert.equal(res.status, 400);
    assert.ok(res.body.errors.html);
  });

  it('needs a CSRF token to change anything', async () => {
    const ada = await signUp('Ada');
    assert.equal((await ada.post('/api/blogs', BLOG, false)).status, 403);
  });

  it('lets only the writer edit a blog, and marks it edited', async () => {
    const ada = await signUp('Ada');
    const bob = await signUp('Bob');
    const { id } = await write(ada);

    assert.equal((await bob.put(`/api/blogs/${id}`, { ...BLOG, title: 'Not yours to change' })).status, 403);

    const res = await ada.put(`/api/blogs/${id}`, { ...BLOG, title: 'A better title for it', html: '<p>Rewritten in full, with more words.</p>' });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.title, 'A better title for it');
    assert.equal(res.body.body, 'Rewritten in full, with more words.');
    assert.ok(res.body.editedAt);
    assert.equal((await ada.put('/api/blogs/999999', BLOG)).status, 404);
    assert.equal((await ada.put('/api/blogs/abc', BLOG)).status, 404);
  });

  it('lets the writer or an admin delete a blog, and nobody else', async () => {
    const ada = await signUp('Ada');
    const bob = await signUp('Bob');
    const root = await signUp('Root');
    await query("UPDATE users SET role = 'admin' WHERE id = ?", [root.id]);

    const first = await write(ada);
    assert.equal((await bob.del(`/api/blogs/${first.id}`)).status, 403);
    assert.equal((await ada.del(`/api/blogs/${first.id}`)).status, 204);

    const second = await write(ada);
    assert.equal((await root.del(`/api/blogs/${second.id}`)).status, 204);
    assert.equal((await ada.get('/api/blogs')).body.blogs.length, 0);
    assert.equal((await ada.del(`/api/blogs/${second.id}`)).status, 404);
  });

  it('removes a writer\'s blogs with their account', async () => {
    const ada = await signUp('Ada');
    await write(ada);
    await query('DELETE FROM users WHERE id = ?', [ada.id]);
    const rows = await query<{ n: number }>('SELECT COUNT(*) AS n FROM blogs');
    assert.equal(Number(rows[0]!.n), 0);
  });

  describe('upvotes and comments', () => {
    it('shares upvotes between everyone, once per person', async () => {
      const ada = await signUp('Ada');
      const bob = await signUp('Bob');
      const { id } = await write(ada);

      assert.deepEqual((await bob.put(`/api/blogs/${id}/like`)).body.likes, [bob.id]);
      assert.deepEqual((await bob.put(`/api/blogs/${id}/like`)).body.likes, [bob.id]); // twice changes nothing
      assert.deepEqual([...(await ada.put(`/api/blogs/${id}/like`)).body.likes].sort(), [ada.id, bob.id].sort());

      const seen = (await ada.get('/api/blogs')).body.blogs[0];
      assert.equal(seen.likes.length, 2);
      assert.deepEqual((await bob.del(`/api/blogs/${id}/like`)).body.likes, [ada.id]);
      assert.equal((await bob.put('/api/blogs/999999/like')).status, 404);
    });

    it('lets anyone comment and reply, and shows it to everyone', async () => {
      const ada = await signUp('Ada');
      const bob = await signUp('Bob');
      const { id } = await write(ada);

      const first = await bob.post(`/api/blogs/${id}/comments`, { text: '  Great read.  ', level: 2, pathName: 'Security' });
      assert.equal(first.status, 201, JSON.stringify(first.body));
      assert.equal(first.body.text, 'Great read.');
      assert.equal(first.body.author.name, 'Bob Writer');
      assert.equal(first.body.author.level, 2);
      assert.equal(first.body.parentId, null);

      const reply = await ada.post(`/api/blogs/${id}/comments`, { text: 'Thanks!', parentId: first.body.id });
      assert.equal(reply.status, 201);
      assert.equal(reply.body.parentId, first.body.id);

      // A reply to a reply is not allowed (replies go one level deep).
      assert.equal((await bob.post(`/api/blogs/${id}/comments`, { text: 'Nested', parentId: reply.body.id })).status, 400);
      // A reply to a comment that is on another blog is not allowed either.
      const other = await write(ada, { title: 'Another blog for the test' });
      assert.equal((await bob.post(`/api/blogs/${other.id}/comments`, { text: 'Wrong blog', parentId: first.body.id })).status, 400);

      const blog = (await ada.get('/api/blogs')).body.blogs.find((b: { id: number }) => b.id === id);
      assert.deepEqual(blog.comments.map((c: { text: string }) => c.text), ['Great read.', 'Thanks!']);
    });

    it('rejects empty and over-long comments', async () => {
      const ada = await signUp('Ada');
      const { id } = await write(ada);
      assert.equal((await ada.post(`/api/blogs/${id}/comments`, { text: '   ' })).status, 400);
      assert.equal((await ada.post(`/api/blogs/${id}/comments`, { text: 'x'.repeat(1001) })).status, 400);
      assert.equal((await ada.post('/api/blogs/999999/comments', { text: 'Hello' })).status, 404);
    });

    it('lets only the writer edit a comment, and the writer or an admin delete it', async () => {
      const ada = await signUp('Ada');
      const bob = await signUp('Bob');
      const root = await signUp('Root');
      await query("UPDATE users SET role = 'admin' WHERE id = ?", [root.id]);
      const { id } = await write(ada);
      const c = (await bob.post(`/api/blogs/${id}/comments`, { text: 'First thought' })).body;

      assert.equal((await ada.put(`/api/blogs/${id}/comments/${c.id}`, { text: 'Hijacked' })).status, 403);
      const edited = await bob.put(`/api/blogs/${id}/comments/${c.id}`, { text: 'Second thought' });
      assert.equal(edited.status, 200, JSON.stringify(edited.body));
      assert.equal(edited.body.text, 'Second thought');
      assert.ok(edited.body.editedAt);

      assert.equal((await ada.del(`/api/blogs/${id}/comments/${c.id}`)).status, 403);
      const reply = (await ada.post(`/api/blogs/${id}/comments`, { text: 'A reply', parentId: c.id })).body;
      assert.equal((await root.del(`/api/blogs/${id}/comments/${c.id}`)).status, 204); // admin
      const blog = (await ada.get('/api/blogs')).body.blogs[0];
      assert.equal(blog.comments.length, 0, 'the reply goes with its parent');
      assert.equal((await ada.del(`/api/blogs/${id}/comments/${reply.id}`)).status, 404);
    });

    it('shares comment likes, and removes everything with the blog', async () => {
      const ada = await signUp('Ada');
      const bob = await signUp('Bob');
      const { id } = await write(ada);
      const c = (await bob.post(`/api/blogs/${id}/comments`, { text: 'Nice' })).body;

      assert.deepEqual((await ada.put(`/api/blogs/${id}/comments/${c.id}/like`)).body.likes, [ada.id]);
      assert.deepEqual((await ada.get('/api/blogs')).body.blogs[0].comments[0].likes, [ada.id]);
      assert.deepEqual((await ada.del(`/api/blogs/${id}/comments/${c.id}/like`)).body.likes, []);

      await ada.put(`/api/blogs/${id}/like`);
      await ada.del(`/api/blogs/${id}`);
      for (const table of ['blog_likes', 'blog_comments', 'blog_comment_likes']) {
        const rows = await query<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`);
        assert.equal(Number(rows[0]!.n), 0, table);
      }
    });

    it('needs a CSRF token to upvote or comment', async () => {
      const ada = await signUp('Ada');
      const { id } = await write(ada);
      assert.equal((await ada.post(`/api/blogs/${id}/comments`, { text: 'Hello' }, false)).status, 403);
    });
  });
});
