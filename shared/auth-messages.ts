// Types, limits and messages shared by the API and the browser. Kept apart from the rules in
// `auth-rules.ts` (which pull in the password strength checker) so that code which only needs a
// message, like the eagerly loaded auth service, does not drag the checker into the first bundle.

export interface SignupInput {
  firstName: string;
  lastName: string;
  username: string;
  email: string;
  password: string;
}

/** Admins can open the admin pages and call the admin API; everyone else is an employee. */
export type UserRole = 'employee' | 'admin';

/** The account details the API sends to the browser (never the password hash). */
export interface PublicUser {
  id: number;
  firstName: string;
  lastName: string;
  /** Null only for accounts created before usernames existed. */
  username: string | null;
  email: string;
  role: UserRole;
}

/** An account as the admin pages list it. */
export interface Learner extends PublicUser {
  /** ISO timestamp of sign up. */
  joinedAt: string;
}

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
  passwordLong: `Use ${PASSWORD_MAX} characters or fewer.`,
  passwordWeak:
    'That password is too easy to guess. Try a few random words together, or something less predictable.',
  passwordPersonal: 'Do not use your name or email in your password.',
} as const;
