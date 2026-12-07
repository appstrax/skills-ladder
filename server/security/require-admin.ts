import type { RequestHandler } from 'express';

import { currentUser, requireUser } from './require-user';

/** Lets only signed-in admins through: 401 without a session, 403 for everyone else. */
export const requireAdmin: RequestHandler = (req, res, next) =>
  requireUser(req, res, () => {
    if (currentUser(res).role !== 'admin') {
      res.status(403).json({ errors: { form: 'Only admins can do that.' } });
      return;
    }
    next();
  });
