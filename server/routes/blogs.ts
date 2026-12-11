import { Router, type NextFunction, type Request, type Response } from 'express';

import { BLOG_MESSAGES, checkBlog, checkComment } from '@shared/blog-rules';

import * as blogs from '../blogs';
import { BlogError } from '../blogs';
import { requireCsrf } from '../security/csrf';
import { currentUser, requireUser } from '../security/require-user';

/** The most JSON a blog request may carry: 60,000 characters of HTML, with room for escaping. */
export const BLOG_BODY_LIMIT = '256kb';

type Handler = (req: Request, res: Response) => Promise<void>;

/** Runs an async handler and turns a BlogError into its status and message. */
const handle =
  (fn: Handler) =>
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await fn(req, res);
    } catch (error) {
      if (error instanceof BlogError) {
        res.status(error.status).json({ errors: { [error.field]: error.message } });
        return;
      }
      next(error);
    }
  };

/** A positive integer id from a route param, or null. */
function idOf(value: unknown): number | null {
  // Plain digits only, so '1e3', '0x10' and ' 5' do not turn into some other id.
  const n = typeof value === 'string' && /^[1-9]\d*$/.test(value) ? Number(value) : value;
  return typeof n === 'number' && Number.isSafeInteger(n) && n > 0 ? n : null;
}

/** Sends the 400 for a failed check and says so, so a handler can `return` at once. */
function invalid<T extends { ok: boolean }>(res: Response, check: T): check is Extract<T, { ok: false }> {
  if (check.ok) return false;
  res.status(400).json({ errors: (check as { errors?: unknown }).errors });
  return true;
}

/** /api/blogs: everyone signed in reads; writers create, change and remove their own. */
export function blogsRouter(): Router {
  const router = Router();
  router.use(requireUser);

  const blogId = (req: Request): number => {
    const id = idOf(req.params['id']);
    if (!id) throw new BlogError(404, 'form', BLOG_MESSAGES.notFound);
    return id;
  };
  const commentId = (req: Request): number => {
    const id = idOf(req.params['commentId']);
    if (!id) throw new BlogError(404, 'form', BLOG_MESSAGES.commentNotFound);
    return id;
  };

  router.get(
    '/',
    handle(async (_req, res) => {
      res.json({ blogs: await blogs.listBlogs() });
    })
  );

  router.get(
    '/:id',
    handle(async (req, res) => {
      res.json(await blogs.getBlog(blogId(req)));
    })
  );

  router.post(
    '/',
    requireCsrf,
    handle(async (req, res) => {
      const check = checkBlog(req.body);
      if (invalid(res, check)) return;
      res.status(201).json(await blogs.createBlog(currentUser(res).id, check.value));
    })
  );

  router.put(
    '/:id',
    requireCsrf,
    handle(async (req, res) => {
      const id = blogId(req);
      const check = checkBlog(req.body);
      if (invalid(res, check)) return;
      res.json(await blogs.updateBlog(currentUser(res).id, id, check.value));
    })
  );

  router.delete(
    '/:id',
    requireCsrf,
    handle(async (req, res) => {
      const id = blogId(req);
      const user = currentUser(res);
      await blogs.deleteBlog(user.id, user.role === 'admin', id);
      res.status(204).end();
    })
  );

  // ---- upvotes and comments ------------------------------------------------------------

  router.put(
    '/:id/like',
    requireCsrf,
    handle(async (req, res) => {
      res.json({ likes: await blogs.setLike(currentUser(res).id, blogId(req), true) });
    })
  );
  router.delete(
    '/:id/like',
    requireCsrf,
    handle(async (req, res) => {
      res.json({ likes: await blogs.setLike(currentUser(res).id, blogId(req), false) });
    })
  );

  router.post(
    '/:id/comments',
    requireCsrf,
    handle(async (req, res) => {
      const id = blogId(req);
      const check = checkComment(req.body);
      if (invalid(res, check)) return;
      res.status(201).json(await blogs.addComment(currentUser(res).id, id, check.value));
    })
  );
  router.put(
    '/:id/comments/:commentId',
    requireCsrf,
    handle(async (req, res) => {
      const id = blogId(req);
      const cid = commentId(req);
      const check = checkComment({ text: (req.body as Record<string, unknown> | undefined)?.['text'] });
      if (invalid(res, check)) return;
      res.json(await blogs.editComment(currentUser(res).id, id, cid, check.value.text));
    })
  );
  router.delete(
    '/:id/comments/:commentId',
    requireCsrf,
    handle(async (req, res) => {
      const user = currentUser(res);
      await blogs.deleteComment(user.id, user.role === 'admin', blogId(req), commentId(req));
      res.status(204).end();
    })
  );
  router.put(
    '/:id/comments/:commentId/like',
    requireCsrf,
    handle(async (req, res) => {
      res.json({ likes: await blogs.setCommentLike(currentUser(res).id, blogId(req), commentId(req), true) });
    })
  );
  router.delete(
    '/:id/comments/:commentId/like',
    requireCsrf,
    handle(async (req, res) => {
      res.json({ likes: await blogs.setCommentLike(currentUser(res).id, blogId(req), commentId(req), false) });
    })
  );

  return router;
}
