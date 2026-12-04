import type { Request, Response } from 'express';

import { config } from '../config';

// The __Host- prefix needs Secure (HTTPS). Over plain http://localhost in development the
// cookies use plain names without Secure, because Safari rejects Secure cookies there.
export const SESSION_COOKIE = config.isProduction ? '__Host-sid' : 'sid';
export const CSRF_COOKIE = config.isProduction ? '__Host-csrf' : 'csrf';

const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const base = {
  httpOnly: true,
  sameSite: 'strict' as const,
  secure: config.isProduction,
  path: '/',
};

/** A cookie's value, or undefined when it is missing or not a plain string. */
export function readCookie(req: Request, name: string): string | undefined {
  const value = (req.cookies as Record<string, unknown> | undefined)?.[name];
  return typeof value === 'string' ? value : undefined;
}

export function setSessionCookie(res: Response, token: string): void {
  res.cookie(SESSION_COOKIE, token, { ...base, maxAge: SESSION_MAX_AGE_MS });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE, base);
}

export function setCsrfCookie(res: Response, token: string): void {
  res.cookie(CSRF_COOKIE, token, base);
}
