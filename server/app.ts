import { existsSync } from 'node:fs';
import path from 'node:path';

import cookieParser from 'cookie-parser';
import express, { type ErrorRequestHandler } from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';

import { MESSAGES } from '@shared/auth-rules';

import { config } from './config';
import * as passwords from './passwords';
import { adminRouter } from './routes/admin';
import { authRouter, type AuthDeps } from './routes/auth';
import { BLOG_BODY_LIMIT, blogsRouter } from './routes/blogs';
import { mentorsRouter } from './routes/mentors';
import { personalityRouter } from './routes/personality';
import { notificationsRouter, usersRouter } from './routes/people';
import { catalogueRouter } from './routes/catalogue';
import { COMPLETION_BODY_LIMIT, learnerRouter, ONBOARDING_BODY_LIMIT } from './routes/learner';
import { requireCsrf } from './security/csrf';
import { requireUser } from './security/require-user';

export interface AppOptions {
  /** Signup attempts per IP per hour (default 20: an office can share one address). */
  signupLimit?: number;
  /** Signup attempts per email address per hour (default 5). */
  signupEmailLimit?: number;
  /** Express `trust proxy` setting; defaults to TRUST_PROXY from the environment. */
  trustProxy?: boolean | number;
  loginLimit?: number;
  globalLimit?: number;
  /** Log method, path and status only; never bodies, cookies or headers. */
  log?: boolean;
  deps?: Partial<AuthDeps>;
  /** Built Angular app to serve. Defaults to dist/skills-ladder/browser; skipped when missing. */
  staticDir?: string;
}

export function buildApp(options: AppOptions = {}): express.Express {
  const {
    signupLimit = 20,
    signupEmailLimit = 5,
    loginLimit = 10,
    globalLimit = 100,
    log = false,
  } = options;
  const deps: AuthDeps = {
    hashPassword: passwords.hashPassword,
    verifyPassword: passwords.verifyPassword,
    verifyAgainstDummy: passwords.verifyAgainstDummy,
    ...options.deps,
  };

  const app = express();
  app.set('trust proxy', options.trustProxy ?? (config.trustProxy ? 1 : false));
  // script-src-attr 'none' relies on the Angular build not inlining critical CSS (it adds an inline
  // onload handler): see optimization.styles.inlineCritical=false in angular.json.
  app.use(
    helmet({
      // Plain http://localhost in development must keep working, so HTTPS is only forced in production.
      strictTransportSecurity: config.isProduction,
      contentSecurityPolicy: {
        directives: {
          'default-src': ["'self'"],
          'script-src': ["'self'"],
          'script-src-attr': ["'none'"],
          // Angular injects component styles as <style> elements, hence 'unsafe-inline' for styles only.
          'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          'font-src': ["'self'", 'https://fonts.gstatic.com', 'data:'],
          'img-src': ["'self'", 'data:'],
          'connect-src': ["'self'"],
          'object-src': ["'none'"],
          'base-uri': ["'self'"],
          'form-action': ["'self'"],
          'frame-ancestors': ["'none'"],
          'upgrade-insecure-requests': config.isProduction ? [] : null,
        },
      },
    })
  );

  if (log) {
    app.use((req, res, next) => {
      res.on('finish', () => console.log(`${req.method} ${req.path} ${res.statusCode}`));
      next();
    });
  }

  app.use(
    rateLimit({
      windowMs: 60 * 1000,
      limit: globalLimit,
      standardHeaders: true,
      legacyHeaders: false,
      handler: (_req, res) => {
        res.status(429).json({ errors: { form: 'Too many requests. Please slow down.' } });
      },
    })
  );

  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use(cookieParser());
  // Certificates are bigger than everything else, so only their upload gets a larger allowance,
  // and only once the sender is signed in and passed the CSRF check.
  app.post(
    '/api/me/learner/courses/:courseId/completion',
    requireUser,
    requireCsrf,
    express.json({ limit: COMPLETION_BODY_LIMIT })
  );
  // Onboarding proof can carry a screenshot for every step.
  app.post(
    '/api/me/learner/onboarding/:courseId',
    requireUser,
    requireCsrf,
    express.json({ limit: ONBOARDING_BODY_LIMIT })
  );
  // A blog is long-form text, so writing one gets a larger allowance than the rest of the API.
  for (const method of ['post', 'put'] as const) {
    app[method]('/api/blogs{/:id}', requireUser, requireCsrf, express.json({ limit: BLOG_BODY_LIMIT }));
  }
  app.use(express.json({ limit: '10kb' }));
  app.use('/api/auth', authRouter(deps, { signupLimit, signupEmailLimit, loginLimit }));
  app.use('/api/mentors', mentorsRouter());
  app.use('/api/blogs', blogsRouter());
  app.use('/api/users', usersRouter());
  app.use('/api/notifications', notificationsRouter());
  app.use('/api/admin', adminRouter());
  app.use('/api/me/learner', learnerRouter());
  app.use('/api/me/personality', personalityRouter());
  app.use('/api/catalogue', catalogueRouter());
  app.use('/api', (_req, res) => {
    res.status(404).json({ errors: { form: 'Not found.' } });
  });

  const staticDir = options.staticDir ?? path.resolve(__dirname, '../dist/skills-ladder/browser');
  if (existsSync(path.join(staticDir, 'index.html'))) {
    app.use(
      express.static(staticDir, {
        setHeaders: (res, file) => {
          if (file.endsWith('.html')) res.set('Cache-Control', 'no-cache');
        },
      })
    );
    // Client-side routes (/signup, /dashboard ...) all get the app shell.
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') return next();
      res.set('Cache-Control', 'no-cache');
      res.sendFile(path.join(staticDir, 'index.html'));
    });
  }

  const onError: ErrorRequestHandler = (
    error: { type?: string; status?: number; name?: string; code?: string },
    _req,
    res,
    _next
  ) => {
    if (error.type === 'entity.too.large') {
      res.status(413).json({ errors: { form: 'That request is too large.' } });
      return;
    }
    if (error.type === 'entity.parse.failed') {
      res.status(400).json({ errors: { form: 'Invalid request.' } });
      return;
    }
    // Names and codes only: error messages can contain submitted values.
    console.error('Request failed:', error.name ?? 'Error', error.code ?? '');
    res.status(500).json({ errors: { form: MESSAGES.generic } });
  };
  app.use(onError);

  return app;
}
