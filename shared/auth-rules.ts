import { COMMON_PASSWORDS } from './common-passwords';

export interface SignupInput {
  firstName: string;
  lastName: string;
  username: string;
  email: string;
  password: string;
}

/** The account details the API sends to the browser (never the password hash). */
export interface PublicUser {
  id: number;
  firstName: string;
  lastName: string;
  /** Null only for accounts created before usernames existed. */
  username: string | null;
  email: string;
}

export type SignupValidation =
  { ok: true; value: SignupInput } | { ok: false; errors: Record<string, string> };

/** Email domains allowed to sign up unless the API is configured otherwise. */
export const DEFAULT_EMAIL_DOMAINS: string[] = ['appstrax.tech'];

export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 128;
export const NAME_MAX = 80;
export const EMAIL_MAX = 254;
export const USERNAME_MIN = 3;
export const USERNAME_MAX = 20;

/** Fixed messages, shared by the API and the sign up form. */
export const MESSAGES = {
  generic: 'Something went wrong. Please try again.',
  firstName: 'Enter your first name using letters, spaces, hyphens or apostrophes.',
  lastName: 'Enter your last name using letters, spaces, hyphens or apostrophes.',
  nameTooLong: `Keep it to ${NAME_MAX} characters or fewer.`,
  username: `Choose a username of ${USERNAME_MIN} to ${USERNAME_MAX} letters, numbers or underscores.`,
  usernameTaken: 'That username is taken. Try another.',
  credentialsRequired: 'Enter your email and password.',
  emailRequired: 'Enter your work email.',
  emailInvalid: 'That does not look like an email address.',
  emailDomain: 'Only @appstrax.tech emails can join. Use your work email.',
  passwordRequired: 'Choose a password.',
  passwordShort: `Use at least ${PASSWORD_MIN} characters.`,
  passwordLong: `Use ${PASSWORD_MAX} characters or fewer.`,
  passwordCommon: 'That password is too common. Try a few random words instead.',
  passwordPersonal: 'Do not use your name or email in your password.',
} as const;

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

/** Returns an error message, or null when the password is acceptable. Cheap checks run first. */
export function validatePassword(
  password: string,
  ctx: { email: string; firstName: string; lastName: string }
): string | null {
  if (typeof password !== 'string' || password.length === 0) return MESSAGES.passwordRequired;
  if (password.length > PASSWORD_MAX) return MESSAGES.passwordLong;
  const normalized = password.normalize('NFKC');
  if (normalized.length < PASSWORD_MIN) return MESSAGES.passwordShort;

  const lower = normalized.toLowerCase();
  if (COMMON_PASSWORDS.has(lower)) return MESSAGES.passwordCommon;

  const local = ctx.email.split('@')[0]?.toLowerCase() ?? '';
  const personal = [local, ctx.firstName.trim().toLowerCase(), ctx.lastName.trim().toLowerCase()];
  if (personal.some((p) => p.length >= 3 && lower.includes(p))) return MESSAGES.passwordPersonal;
  return null;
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

  const passwordError = validatePassword(password, { email, firstName, lastName });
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
