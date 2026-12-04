import type { PublicUser } from '@shared/auth-rules';

import { query } from './db';

export type User = PublicUser;

export interface NewUser {
  firstName: string;
  lastName: string;
  username: string;
  email: string;
  passwordHash: string;
}

/** An account already uses this email or username; `field` says which. */
export class DuplicateUserError extends Error {
  constructor(readonly field: 'email' | 'username') {
    super(`${field} already registered`);
    this.name = 'DuplicateUserError';
  }
}

interface UserRow {
  id: number;
  first_name: string;
  last_name: string;
  username: string | null;
  email: string;
  password_hash: string;
}

/** The columns that make up the public user. */
export type PublicUserRow = Pick<UserRow, 'id' | 'first_name' | 'last_name' | 'username' | 'email'>;

export function toUser(row: PublicUserRow): User {
  return {
    id: Number(row.id),
    firstName: row.first_name,
    lastName: row.last_name,
    username: row.username,
    email: row.email,
  };
}

/** Inserts a user. The unique indexes on email and username make this safe under concurrent signups. */
export async function createUser(input: NewUser): Promise<User> {
  try {
    const result = (await query(
      'INSERT INTO users (first_name, last_name, username, email, password_hash) VALUES (?, ?, ?, ?, ?)',
      [input.firstName, input.lastName, input.username, input.email, input.passwordHash]
    )) as unknown as { insertId: number };
    return {
      id: Number(result.insertId),
      firstName: input.firstName,
      lastName: input.lastName,
      username: input.username,
      email: input.email,
    };
  } catch (error) {
    if ((error as { errno?: number }).errno === 1062) {
      // The email index is older, so MySQL reports it first when both columns collide.
      const message = (error as { sqlMessage?: string }).sqlMessage ?? '';
      if (message.includes('users_username_unique')) throw new DuplicateUserError('username');
      if (message.includes('users_email_unique')) throw new DuplicateUserError('email');
    }
    throw error;
  }
}

export async function findUserByEmail(
  email: string
): Promise<(User & { passwordHash: string }) | null> {
  const rows = await query<UserRow>(
    'SELECT id, first_name, last_name, username, email, password_hash FROM users WHERE email = ? LIMIT 1',
    [email]
  );
  const row = rows[0];
  return row ? { ...toUser(row), passwordHash: row.password_hash } : null;
}
