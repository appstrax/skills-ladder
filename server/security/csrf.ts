import crypto from 'node:crypto';

import type { NextFunction, Request, Response } from 'express';

import { config } from '../config';
import { CSRF_COOKIE, readCookie } from './cookies';

export const newCsrfToken = () => crypto.randomBytes(32).toString('base64url');

function safeEqual(a: unknown, b: unknown): boolean {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length === 0) return false;
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/**
 * Guards state-changing requests: the Origin must be ours, and the X-CSRF-Token header must match
 * the CSRF cookie (double submit). SameSite=Strict on the cookies is a third layer.
 */
export function requireCsrf(req: Request, res: Response, next: NextFunction): void {
  const origin = req.get('origin');
  if (
    origin !== config.publicOrigin ||
    !safeEqual(req.get('x-csrf-token'), readCookie(req, CSRF_COOKIE))
  ) {
    res
      .status(403)
      .json({ errors: { form: 'Your session expired. Refresh the page and try again.' } });
    return;
  }
  next();
}
