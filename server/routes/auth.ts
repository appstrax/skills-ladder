import { Router, type Request } from 'express';
import rateLimit from 'express-rate-limit';

import {
  EMAIL_MAX,
  MESSAGES,
  normalizeEmail,
  PASSWORD_MAX,
  validateSignup,
} from '@shared/auth-rules';
import { config } from '../config';
import * as passwords from '../passwords';
import {
  clearSessionCookie,
  CSRF_COOKIE,
  readCookie,
  SESSION_COOKIE,
  setCsrfCookie,
  setSessionCookie,
} from '../security/cookies';
import { isCsrfToken, newCsrfToken, requireCsrf } from '../security/csrf';
import { createSession, deleteSession, getSession } from '../sessions';
import { createUser, DuplicateUserError, findUserByEmail } from '../users';

export interface AuthDeps {
  hashPassword: typeof passwords.hashPassword;
  verifyPassword: typeof passwords.verifyPassword;
  verifyAgainstDummy: typeof passwords.verifyAgainstDummy;
}

export interface AuthLimits {
  /** Signup attempts per IP per hour. */
  signupLimit: number;
  /** Signup attempts per email address per hour. */
  signupEmailLimit: number;
  /** Login attempts per IP per 15 minutes. */
  loginLimit: number;
}

const HOUR = 60 * 60 * 1000;

function limiter(limit: number, windowMs: number, key?: (req: Request) => string | undefined) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    // With a key function the limiter counts per key (for example per email); requests without a
    // key are skipped by this limiter (the per-IP one still counts them).
    ...(key
      ? { keyGenerator: (req) => key(req as Request) ?? '', skip: (req) => !key(req as Request) }
      : {}),
    handler: (_req, res) => {
      res
        .status(429)
        .json({ errors: { form: 'Too many attempts. Please wait a while and try again.' } });
    },
  });
}

/** What a sign up is told when its email or username is already used. */
const TAKEN_MESSAGES = {
  email: 'That email is already registered. Try signing in.',
  username: MESSAGES.usernameTaken,
} as const;

const emailOf = (req: Request): string | undefined => {
  const email = (req.body as { email?: unknown } | undefined)?.email;
  return typeof email === 'string' && email.length > 0
    ? `email:${normalizeEmail(email).slice(0, EMAIL_MAX)}`
    : undefined;
};

export function authRouter(deps: AuthDeps, limits: AuthLimits): Router {
  const router = Router();

  router.get('/csrf', (req, res) => {
    // Reuse the browser's token: it fetches one before every change, so a new token per call
    // would make two changes sent at once refuse each other. Double submit only needs the
    // header and cookie to match; SameSite=Strict and the Origin check do the rest.
    const existing = readCookie(req, CSRF_COOKIE);
    const token = isCsrfToken(existing) ? existing : newCsrfToken();
    setCsrfCookie(res, token);
    res.json({ token });
  });

  router.post(
    '/signup',
    // CSRF first: requests that fail it are not counted, so strangers cannot use up an allowance.
    requireCsrf,
    limiter(limits.signupLimit, HOUR),
    limiter(limits.signupEmailLimit, HOUR, emailOf),
    async (req, res) => {
      const result = validateSignup(req.body, config.allowedEmailDomains);
      if (!result.ok) {
        res.status(400).json({ errors: result.errors });
        return;
      }
      const { firstName, lastName, username, email, password } = result.value;
      try {
        const passwordHash = await deps.hashPassword(password);
        const user = await createUser({ firstName, lastName, username, email, passwordHash });
        setSessionCookie(res, await createSession(user.id));
        res.status(201).json({ user });
      } catch (error) {
        if (error instanceof DuplicateUserError) {
          res.status(409).json({ errors: { [error.field]: TAKEN_MESSAGES[error.field] } });
          return;
        }
        throw error;
      }
    }
  );

  router.post(
    '/login',
    requireCsrf,
    // Per IP only. A per-email counter would let anyone lock a colleague out of signing in by
    // failing logins as them; argon2 cost and the password rules limit guessing instead.
    limiter(limits.loginLimit, 15 * 60 * 1000),
    async (req, res) => {
      const { email, password } = (req.body ?? {}) as Record<string, unknown>;
      if (
        typeof email !== 'string' ||
        typeof password !== 'string' ||
        !email ||
        !password ||
        email.length > EMAIL_MAX ||
        password.length > PASSWORD_MAX
      ) {
        res.status(400).json({ errors: { form: MESSAGES.credentialsRequired } });
        return;
      }

      const user = await findUserByEmail(normalizeEmail(email));
      // An unknown email still costs one hash check, so timing does not reveal who has an account.
      const ok = user
        ? await deps.verifyPassword(user.passwordHash, password)
        : (await deps.verifyAgainstDummy(password), false);
      if (!user || !ok) {
        res.status(401).json({ errors: { form: 'Email or password is incorrect.' } });
        return;
      }

      // Rotate: whatever session this browser held before is no longer valid.
      const previous = readCookie(req, SESSION_COOKIE);
      if (previous) await deleteSession(previous);

      setSessionCookie(res, await createSession(user.id));
      const { passwordHash: _hash, ...safe } = user;
      res.json({ user: safe });
    }
  );

  router.post('/logout', requireCsrf, async (req, res) => {
    const token = readCookie(req, SESSION_COOKIE);
    if (token) await deleteSession(token);
    clearSessionCookie(res);
    res.status(204).end();
  });

  router.get('/me', async (req, res) => {
    const token = readCookie(req, SESSION_COOKIE);
    const user = token ? await getSession(token) : null;
    if (!user) {
      res.status(401).json({ errors: { form: 'Not signed in.' } });
      return;
    }
    res.json({ user });
  });

  return router;
}
