import type { RequestHandler, Response } from 'express';

import { getSession } from '../sessions';
import type { User } from '../users';
import { readCookie, SESSION_COOKIE } from './cookies';

/** The signed-in account, as `requireUser` or `requireAdmin` left it. */
export const currentUser = (res: Response): User => res.locals['user'] as User;

/**
 * Lets only signed-in accounts through (401 otherwise). The session and role are read on every
 * request, so a removed role or ended session takes effect straight away.
 */
export const requireUser: RequestHandler = async (req, res, next) => {
  const token = readCookie(req, SESSION_COOKIE);
  const user = token ? await getSession(token) : null;
  if (!user) {
    res.status(401).json({ errors: { form: 'Not signed in.' } });
    return;
  }
  res.locals['user'] = user;
  next();
};

/** Lets only signed-in admins through: 401 without a session, 403 for everyone else. */
export const requireAdmin: RequestHandler = (req, res, next) =>
  requireUser(req, res, () => {
    if (currentUser(res).role !== 'admin') {
      res.status(403).json({ errors: { form: 'Only admins can do that.' } });
      return;
    }
    next();
  });
