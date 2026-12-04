import type { Learner, PublicUser, UserRole } from '@shared/auth-rules';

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
  role: UserRole;
  password_hash: string;
  created_at: Date;
}

/** The columns that make up the public user. */
export type PublicUserRow = Pick<
  UserRow,
  'id' | 'first_name' | 'last_name' | 'username' | 'email' | 'role'
>;

export function toUser(row: PublicUserRow): User {
  return {
    id: Number(row.id),
    firstName: row.first_name,
    lastName: row.last_name,
    username: row.username,
    email: row.email,
    role: row.role,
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
      role: 'employee',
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
    'SELECT id, first_name, last_name, username, email, role, password_hash FROM users WHERE email = ? LIMIT 1',
    [email]
  );
  const row = rows[0];
  return row ? { ...toUser(row), passwordHash: row.password_hash } : null;
}

type LearnerRow = PublicUserRow & Pick<UserRow, 'created_at'>;

const LEARNER_COLUMNS = 'id, first_name, last_name, username, email, role, created_at';

function toLearner(row: LearnerRow): Learner {
  return { ...toUser(row), joinedAt: new Date(row.created_at).toISOString() };
}

/** Accounts whose name, username or email contains `search` (all when empty), by name. */
export async function listLearners(search = ''): Promise<Learner[]> {
  // Escape LIKE wildcards so a search is always plain text.
  const like = `%${search.trim().replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  const rows = await query<LearnerRow>(
    `SELECT ${LEARNER_COLUMNS} FROM users
      WHERE CONCAT_WS(' ', first_name, last_name, username, email) LIKE ?
      ORDER BY first_name, last_name, id
      LIMIT 200`,
    [like]
  );
  return rows.map(toLearner);
}

/** How many accounts there are, however many a search lists. */
export async function countLearners(): Promise<number> {
  const rows = await query<{ total: number }>('SELECT COUNT(*) AS total FROM users');
  return Number(rows[0]?.total ?? 0);
}

export async function findLearner(id: number): Promise<Learner | null> {
  const rows = await query<LearnerRow>(`SELECT ${LEARNER_COLUMNS} FROM users WHERE id = ?`, [id]);
  return rows[0] ? toLearner(rows[0]) : null;
}

/** Grants or removes admin rights. Returns false when no account has that email. */
export async function setRole(email: string, role: UserRole): Promise<boolean> {
  const result = (await query('UPDATE users SET role = ? WHERE email = ?', [
    role,
    email,
  ])) as unknown as { affectedRows: number };
  return result.affectedRows > 0;
}
