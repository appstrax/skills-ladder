import { Router } from 'express';
import rateLimit from 'express-rate-limit';

import { searchPeople } from '../mentors';
import { listNotifications, markAllRead, markRead } from '../notifications';
import { requireCsrf } from '../security/csrf';
import { currentUser, requireUser } from '../security/require-user';

/** GET /api/users/search?q= : colleagues by name, for the recommend form. Names only. */
export function usersRouter(): Router {
  const router = Router();
  router.use(requireUser);
  router.get(
    '/search',
    // Searching is cheap but could be used to list everyone; keep it to typing speed. This limit
    // counts per account, so colleagues behind one office address don't use up each other's
    // searches (the app-wide per-IP limit in app.ts still applies on top).
    rateLimit({
      windowMs: 60 * 1000,
      limit: 60,
      standardHeaders: true,
      legacyHeaders: false,
      keyGenerator: (_req, res) => `user:${currentUser(res).id}`,
      handler: (_req, res) => {
        res.status(429).json({ errors: { form: 'Too many searches. Please wait a moment.' } });
      },
    }),
    async (req, res, next) => {
      try {
        const q = typeof req.query['q'] === 'string' ? req.query['q'].trim().slice(0, 60) : '';
        res.json({ people: q.length < 2 ? [] : await searchPeople(currentUser(res).id, q) });
      } catch (error) {
        next(error);
      }
    }
  );
  return router;
}

/** The bell menu: list, mark one read, mark all read. */
export function notificationsRouter(): Router {
  const router = Router();
  router.use(requireUser);

  router.get('/', async (_req, res, next) => {
    try {
      res.json({ notifications: await listNotifications(currentUser(res).id) });
    } catch (error) {
      next(error);
    }
  });

  router.post('/read-all', requireCsrf, async (_req, res, next) => {
    try {
      await markAllRead(currentUser(res).id);
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  router.post('/:id/read', requireCsrf, async (req, res, next) => {
    try {
      const id = Number(req.params['id']);
      if (!Number.isSafeInteger(id) || id <= 0) {
        res.status(400).json({ errors: { form: 'Invalid request.' } });
        return;
      }
      await markRead(currentUser(res).id, id);
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  return router;
}
