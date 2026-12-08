import dotenv from 'dotenv';

import { DEFAULT_EMAIL_DOMAINS } from '@shared/auth-rules';

dotenv.config({ quiet: true });

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing ${name}. Copy .env.example to .env and fill it in.`);
  }
  return value;
}

const env = process.env['NODE_ENV'] ?? 'development';

// Every POST is rejected unless the Origin matches, so a forgotten value would break sign up in
// production. Fail at startup instead of at the first request.
if (env === 'production') required('PUBLIC_ORIGIN');

/**
 * The browser origin as the Origin header spells it: scheme and host, no path or trailing slash.
 * A bare host (easy to set on a hosting dashboard) is read as https.
 */
export function normalizeOrigin(value: string): string {
  const trimmed = value.trim().replace(/\/+$/, '');
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export const config = {
  isProduction: env === 'production',
  port: Number(process.env['PORT'] ?? 3000),
  /** The browser origin allowed to call state-changing endpoints. */
  publicOrigin: normalizeOrigin(process.env['PUBLIC_ORIGIN'] ?? 'http://localhost:4200'),
  trustProxy: process.env['TRUST_PROXY'] === 'true',
  allowedEmailDomains: (process.env['ALLOWED_EMAIL_DOMAINS'] ?? DEFAULT_EMAIL_DOMAINS.join(','))
    .split(',')
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean),
  db: {
    host: required('DB_HOST'),
    port: Number(process.env['DB_PORT'] ?? 3306),
    name: required('DB_NAME'),
    user: required('DB_USER'),
    password: required('DB_PASSWORD'),
    ssl: process.env['DB_SSL'] === 'true',
    /** Lets a local MySQL 8 container hand over its RSA key for password auth; leave off on TLS hosts. */
    allowPublicKeyRetrieval: process.env['DB_ALLOW_PUBLIC_KEY_RETRIEVAL'] === 'true',
  },
} as const;
