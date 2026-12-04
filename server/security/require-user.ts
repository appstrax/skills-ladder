import type { NextFunction, Request, Response } from 'express';

import { getSession } from '../sessions';
import type { User } from '../users';
import { readCookie, SESSION_COOKIE } from './cookies';

/** Lets the request through only with a valid session, and puts the user on `res.locals.user`. */
export async function requireUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const token = readCookie(req, SESSION_COOKIE);
    const user = token ? await getSession(token) : null;
    if (!user) {
      res.status(401).json({ errors: { form: 'Not signed in.' } });
      return;
    }
    res.locals['user'] = user;
    next();
  } catch (error) {
    next(error);
  }
}

/** The signed-in user. Only valid after `requireUser`. */
export const currentUser = (res: Response): User => res.locals['user'] as User;
