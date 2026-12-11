import type { ResultSetHeader } from 'mysql2/promise';

import type { Blog, BlogAuthor, BlogComment } from '@shared/blog-api';
import { BLOG_MESSAGES, type CleanBlog, type CommentCheck } from '@shared/blog-rules';

import { query } from './db';

/** A rule the request broke. `status` is the HTTP status the route answers with. */
export class BlogError extends Error {
  constructor(
    readonly status: number,
    readonly field: string,
    message: string
  ) {
    super(message);
    this.name = 'BlogError';
  }
}

interface BlogRow {
  id: number;
  user_id: number;
  title: string;
  body: string;
  html: string | null;
  tags: string[] | string;
  author_level: number;
  author_path: string | null;
  created_at: Date;
  edited_at: Date | null;
  first_name: string;
  last_name: string;
}

const columns = (html: string) => `SELECT b.id, b.user_id, b.title, b.body, ${html} AS html, b.tags, b.author_level, b.author_path,
                       b.created_at, b.edited_at, u.first_name, u.last_name
                  FROM blogs b JOIN users u ON u.id = b.user_id`;
const SELECT = columns('b.html');
/** The feed does not need each blog's formatted text, only the plain text; that comes with the one blog. */
const SELECT_LIST = columns('NULL');

function toBlog(row: BlogRow, likes: number[] = [], comments: BlogComment[] = []): Blog {
  const tags = typeof row.tags === 'string' ? (JSON.parse(row.tags) as string[]) : row.tags;
  return {
    id: Number(row.id),
    author: {
      id: Number(row.user_id),
      name: `${row.first_name} ${row.last_name}`,
      initials: `${row.first_name[0] ?? ''}${row.last_name[0] ?? ''}`.toUpperCase(),
      pathName: row.author_path,
      level: row.author_level,
    },
    title: row.title,
    body: row.body,
    html: row.html,
    tags,
    createdAt: new Date(row.created_at).toISOString(),
    editedAt: row.edited_at ? new Date(row.edited_at).toISOString() : null,
    likes,
    comments,
  };
}

async function find(id: number): Promise<BlogRow | null> {
  return (await query<BlogRow>(`${SELECT} WHERE b.id = ?`, [id]))[0] ?? null;
}

interface CommentRow {
  id: number;
  blog_id: number;
  user_id: number;
  parent_id: number | null;
  body: string;
  author_level: number;
  author_path: string | null;
  created_at: Date;
  edited_at: Date | null;
  first_name: string;
  last_name: string;
}

const marks = (n: number) => Array.from({ length: n }, () => '?').join(', ');

function toComment(row: CommentRow, likes: number[]): BlogComment {
  const author: BlogAuthor = {
    id: Number(row.user_id),
    name: `${row.first_name} ${row.last_name}`,
    initials: `${row.first_name[0] ?? ''}${row.last_name[0] ?? ''}`.toUpperCase(),
    pathName: row.author_path,
    level: row.author_level,
  };
  return {
    id: Number(row.id),
    author,
    text: row.body,
    createdAt: new Date(row.created_at).toISOString(),
    editedAt: row.edited_at ? new Date(row.edited_at).toISOString() : null,
    parentId: row.parent_id === null ? null : Number(row.parent_id),
    likes,
  };
}

/** Adds each blog's upvotes and comments (with their likes), using three queries for all of them. */
async function hydrate(rows: BlogRow[]): Promise<Blog[]> {
  if (!rows.length) return [];
  const ids = rows.map((r) => Number(r.id));
  const [likeRows, commentRows] = await Promise.all([
    query<{ blog_id: number; user_id: number }>(
      `SELECT blog_id, user_id FROM blog_likes WHERE blog_id IN (${marks(ids.length)})`,
      ids
    ),
    query<CommentRow>(
      `SELECT c.id, c.blog_id, c.user_id, c.parent_id, c.body, c.author_level, c.author_path,
              c.created_at, c.edited_at, u.first_name, u.last_name
         FROM blog_comments c JOIN users u ON u.id = c.user_id
        WHERE c.blog_id IN (${marks(ids.length)}) ORDER BY c.created_at, c.id`,
      ids
    ),
  ]);
  const commentLikes = commentRows.length
    ? await query<{ comment_id: number; user_id: number }>(
        `SELECT comment_id, user_id FROM blog_comment_likes WHERE comment_id IN (${marks(commentRows.length)})`,
        commentRows.map((c) => Number(c.id))
      )
    : [];

  const group = <T>(rows: T[], key: (r: T) => number, value: (r: T) => number): Map<number, number[]> => {
    const map = new Map<number, number[]>();
    for (const r of rows) {
      const list = map.get(key(r)) ?? [];
      list.push(value(r));
      map.set(key(r), list);
    }
    return map;
  };
  const likesOfBlog = group(likeRows, (l) => Number(l.blog_id), (l) => Number(l.user_id));
  const likesOfComment = group(commentLikes, (l) => Number(l.comment_id), (l) => Number(l.user_id));
  const commentsOfBlog = new Map<number, BlogComment[]>();
  for (const c of commentRows) {
    const list = commentsOfBlog.get(Number(c.blog_id)) ?? [];
    list.push(toComment(c, likesOfComment.get(Number(c.id)) ?? []));
    commentsOfBlog.set(Number(c.blog_id), list);
  }
  return rows.map((r) => toBlog(r, likesOfBlog.get(Number(r.id)) ?? [], commentsOfBlog.get(Number(r.id)) ?? []));
}

async function one(id: number): Promise<Blog> {
  const row = await find(id);
  if (!row) throw new BlogError(404, 'form', BLOG_MESSAGES.notFound);
  return (await hydrate([row]))[0]!;
}

/** One blog with its formatted text, upvotes and comments. */
export const getBlog = one;

/** The newest blogs first, with their upvotes and comments but not their formatted text (`html` is null). */
export async function listBlogs(limit = 200): Promise<Blog[]> {
  const rows = await query<BlogRow>(`${SELECT_LIST} ORDER BY b.created_at DESC, b.id DESC LIMIT ${Math.trunc(limit)}`);
  return hydrate(rows);
}

export async function createBlog(userId: number, blog: CleanBlog): Promise<Blog> {
  // For an INSERT, `query` hands back the result header (with insertId) in place of rows.
  const result = (await query<ResultSetHeader>(
    `INSERT INTO blogs (user_id, title, body, html, tags, author_level, author_path)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [userId, blog.title, blog.body, blog.html, JSON.stringify(blog.tags), blog.level, blog.pathName]
  )) as unknown as ResultSetHeader;
  return one(Number(result.insertId));
}

/** Changes a blog. Only its writer can. */
export async function updateBlog(userId: number, id: number, blog: CleanBlog): Promise<Blog> {
  const row = await find(id);
  if (!row) throw new BlogError(404, 'form', BLOG_MESSAGES.notFound);
  if (Number(row.user_id) !== userId) throw new BlogError(403, 'form', BLOG_MESSAGES.notYours);
  await query(
    `UPDATE blogs SET title = ?, body = ?, html = ?, tags = ?, edited_at = CURRENT_TIMESTAMP(3) WHERE id = ?`,
    [blog.title, blog.body, blog.html, JSON.stringify(blog.tags), id]
  );
  return one(id);
}

/** Removes a blog. Its writer can, and so can an admin. */
export async function deleteBlog(userId: number, isAdmin: boolean, id: number): Promise<void> {
  const row = await find(id);
  if (!row) throw new BlogError(404, 'form', BLOG_MESSAGES.notFound);
  if (Number(row.user_id) !== userId && !isAdmin) throw new BlogError(403, 'form', BLOG_MESSAGES.notYours);
  await query('DELETE FROM blogs WHERE id = ?', [id]);
}

// ---- upvotes and comments ---------------------------------------------------------------

async function requireBlog(id: number): Promise<void> {
  if (!(await find(id))) throw new BlogError(404, 'form', BLOG_MESSAGES.notFound);
}

async function findComment(blogId: number, commentId: number): Promise<CommentRow> {
  const row = (
    await query<CommentRow>(
      `SELECT c.id, c.blog_id, c.user_id, c.parent_id, c.body, c.author_level, c.author_path,
              c.created_at, c.edited_at, u.first_name, u.last_name
         FROM blog_comments c JOIN users u ON u.id = c.user_id WHERE c.id = ? AND c.blog_id = ?`,
      [commentId, blogId]
    )
  )[0];
  if (!row) throw new BlogError(404, 'form', BLOG_MESSAGES.commentNotFound);
  return row;
}

/** Upvotes or un-upvotes a blog (doing it twice changes nothing). Returns who has upvoted it. */
export async function setLike(userId: number, blogId: number, on: boolean): Promise<number[]> {
  await requireBlog(blogId);
  if (on) await query('INSERT IGNORE INTO blog_likes (blog_id, user_id) VALUES (?, ?)', [blogId, userId]);
  else await query('DELETE FROM blog_likes WHERE blog_id = ? AND user_id = ?', [blogId, userId]);
  return (await query<{ user_id: number }>('SELECT user_id FROM blog_likes WHERE blog_id = ?', [blogId])).map((r) => Number(r.user_id));
}

/** Adds a comment, or a reply to a top-level comment of the same blog. */
export async function addComment(
  userId: number,
  blogId: number,
  input: Extract<CommentCheck, { ok: true }>['value']
): Promise<BlogComment> {
  await requireBlog(blogId);
  if (input.parentId !== null) {
    const parent = (
      await query<{ parent_id: number | null }>('SELECT parent_id FROM blog_comments WHERE id = ? AND blog_id = ?', [input.parentId, blogId])
    )[0];
    if (!parent || parent.parent_id !== null) throw new BlogError(400, 'parentId', BLOG_MESSAGES.badParent);
  }
  const result = (await query(
    `INSERT INTO blog_comments (blog_id, user_id, parent_id, body, author_level, author_path)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [blogId, userId, input.parentId, input.text, input.level, input.pathName]
  )) as unknown as ResultSetHeader;
  return toComment(await findComment(blogId, Number(result.insertId)), []);
}

/** Changes the text of a comment. Only its writer can. */
export async function editComment(userId: number, blogId: number, commentId: number, text: string): Promise<BlogComment> {
  const row = await findComment(blogId, commentId);
  if (Number(row.user_id) !== userId) throw new BlogError(403, 'form', BLOG_MESSAGES.notYours);
  await query('UPDATE blog_comments SET body = ?, edited_at = CURRENT_TIMESTAMP(3) WHERE id = ?', [text, commentId]);
  const likes = await query<{ user_id: number }>('SELECT user_id FROM blog_comment_likes WHERE comment_id = ?', [commentId]);
  return toComment(await findComment(blogId, commentId), likes.map((l) => Number(l.user_id)));
}

/** Removes a comment and the replies under it. Its writer can, and so can an admin. */
export async function deleteComment(userId: number, isAdmin: boolean, blogId: number, commentId: number): Promise<void> {
  const row = await findComment(blogId, commentId);
  if (Number(row.user_id) !== userId && !isAdmin) throw new BlogError(403, 'form', BLOG_MESSAGES.notYours);
  await query('DELETE FROM blog_comments WHERE id = ?', [commentId]);
}

/** Likes or un-likes a comment. Returns who has liked it. */
export async function setCommentLike(userId: number, blogId: number, commentId: number, on: boolean): Promise<number[]> {
  await findComment(blogId, commentId);
  if (on) await query('INSERT IGNORE INTO blog_comment_likes (comment_id, user_id) VALUES (?, ?)', [commentId, userId]);
  else await query('DELETE FROM blog_comment_likes WHERE comment_id = ? AND user_id = ?', [commentId, userId]);
  return (await query<{ user_id: number }>('SELECT user_id FROM blog_comment_likes WHERE comment_id = ?', [commentId])).map((r) => Number(r.user_id));
}
