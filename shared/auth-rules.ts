import {
  EMAIL_MAX,
  MESSAGES,
  NAME_MAX,
  PASSWORD_MAX,
  USERNAME_MAX,
  USERNAME_MIN,
  type SignupInput,
} from './auth-messages';
import { MIN_PASSWORD_SCORE, passwordScore } from './password-strength';

export * from './auth-messages';

export type SignupValidation =
  { ok: true; value: SignupInput } | { ok: false; errors: Record<string, string> };

/** Email domains allowed to sign up unless the API is configured otherwise. */
export const DEFAULT_EMAIL_DOMAINS: string[] = ['appstrax.tech'];

// Letters of any script, combining marks, spaces, apostrophes and hyphens.
const NAME_PATTERN = /^[\p{L}\p{M}][\p{L}\p{M}' ’-]*$/u;

const USERNAME_PATTERN = /^[A-Za-z0-9_]+$/;

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

/** Returns an error message, or null when the username is acceptable. */
export function validateUsername(raw: string): string | null {
  if (typeof raw !== 'string') return MESSAGES.username;
  const name = raw.trim();
  if (name.length < USERNAME_MIN || name.length > USERNAME_MAX) return MESSAGES.username;
  return USERNAME_PATTERN.test(name) ? null : MESSAGES.username;
}

export function normalizeEmail(raw: string): string {
  return raw.normalize('NFKC').trim().toLowerCase();
}

/** True when the text looks like one address: no spaces and exactly one "@" with text each side. */
function hasEmailShape(email: string): boolean {
  if (email.length > EMAIL_MAX || /\s/.test(email)) return false;
  const parts = email.split('@');
  return parts.length === 2 && Boolean(parts[0]) && Boolean(parts[1]);
}

/** True when the email has a valid shape and its domain is one of `domains` (exact match). */
export function isAllowedEmail(email: string, domains: string[]): boolean {
  if (!hasEmailShape(email)) return false;
  const domain = email.split('@')[1];
  return domains.some((d) => d.toLowerCase() === domain);
}

/** Returns an error message, or null when the name is acceptable. */
export function validateName(
  raw: string,
  field: 'firstName' | 'lastName' = 'firstName'
): string | null {
  if (typeof raw !== 'string') return MESSAGES[field];
  const name = raw.trim();
  if (name.length === 0) return MESSAGES[field];
  if (name.length > NAME_MAX) return MESSAGES.nameTooLong;
  if (!NAME_PATTERN.test(name)) return MESSAGES[field];
  return null;
}

/** What a password must not resemble: the person's own name, email and username. */
export interface PasswordContext {
  email: string;
  firstName: string;
  lastName: string;
  username?: string;
}

/** The words from the person's details that count as guessable, lowercased. */
export function personalWords(ctx: PasswordContext): string[] {
  const local = ctx.email.split('@')[0] ?? '';
  return [local, ctx.firstName, ctx.lastName, ctx.username ?? '']
    .map((word) => word.trim().toLowerCase())
    .filter((word) => word.length >= 3);
}

/**
 * Returns an error message, or null when the password is acceptable. There is no minimum length:
 * a password passes when it is hard to guess (see `passwordScore`), so a short random one can pass
 * and a long predictable one cannot. The maximum only protects the server from hashing huge input.
 */
export function validatePassword(password: string, ctx: PasswordContext): string | null {
  if (typeof password !== 'string' || password.length === 0) return MESSAGES.passwordRequired;
  if (password.length > PASSWORD_MAX) return MESSAGES.passwordLong;
  const normalized = password.normalize('NFKC');

  const lower = normalized.toLowerCase();
  if (personalWords(ctx).some((word) => lower.includes(word))) return MESSAGES.passwordPersonal;

  return passwordScore(normalized, personalWords(ctx)) >= MIN_PASSWORD_SCORE
    ? null
    : MESSAGES.passwordWeak;
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/** Validates a raw sign up payload and returns normalised values or one message per bad field. */
export function validateSignup(input: unknown, domains: string[]): SignupValidation {
  const raw = (
    typeof input === 'object' && input !== null && !Array.isArray(input) ? input : {}
  ) as Record<string, unknown>;

  const firstName = asString(raw['firstName']);
  const lastName = asString(raw['lastName']);
  const username = asString(raw['username']);
  const email = normalizeEmail(asString(raw['email']));
  const password = asString(raw['password']);

  const errors: Record<string, string> = {};

  const firstError = validateName(firstName, 'firstName');
  if (firstError) errors['firstName'] = firstError;
  const lastError = validateName(lastName, 'lastName');
  if (lastError) errors['lastName'] = lastError;

  const usernameError = validateUsername(username);
  if (usernameError) errors['username'] = usernameError;

  if (email.length === 0) errors['email'] = MESSAGES.emailRequired;
  else if (!hasEmailShape(email)) errors['email'] = MESSAGES.emailInvalid;
  else if (!isAllowedEmail(email, domains)) errors['email'] = MESSAGES.emailDomain;

  const passwordError = validatePassword(password, { email, firstName, lastName, username });
  if (passwordError) errors['password'] = passwordError;

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      username: normalizeUsername(username),
      email,
      password,
    },
  };
}
