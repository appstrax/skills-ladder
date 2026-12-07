import crypto from 'node:crypto';

import { query } from './db';
import { PublicUserRow, toUser, User } from './users';

/** Sessions end after 8 hours without use, and always after 7 days. */
const IDLE_HOURS = 8;
const ABSOLUTE_DAYS = 7;

const sha256 = (token: string) => crypto.createHash('sha256').update(token).digest('hex');

/** Creates a session and returns the raw token for the cookie. Only its hash is stored. */
export async function createSession(userId: number): Promise<string> {
  const token = crypto.randomBytes(32).toString('base64url');
  await query(
    `INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, NOW(3) + INTERVAL ${ABSOLUTE_DAYS} DAY)`,
    [sha256(token), userId]
  );
  return token;
}

/** The user behind a token, or null when it is unknown or expired. Using it keeps it alive. */
export async function getSession(token: string): Promise<User | null> {
  if (!token) return null;
  const id = sha256(token);
  const rows = await query<PublicUserRow>(
    `SELECT u.id, u.first_name, u.last_name, u.username, u.email, u.role
       FROM sessions s
       JOIN users u ON u.id = s.user_id
      WHERE s.id = ?
        AND s.expires_at > NOW(3)
        AND s.last_seen_at > NOW(3) - INTERVAL ${IDLE_HOURS} HOUR`,
    [id]
  );
  const row = rows[0];
  if (!row) return null;
  // Idle expiry is hours, so refreshing once a minute is plenty and spares a write per page load.
  await query(
    'UPDATE sessions SET last_seen_at = NOW(3) WHERE id = ? AND last_seen_at < NOW(3) - INTERVAL 1 MINUTE',
    [id]
  );
  return toUser(row);
}

export async function deleteSession(token: string): Promise<void> {
  await query('DELETE FROM sessions WHERE id = ?', [sha256(token)]);
}

/** Housekeeping: removes sessions that can never be used again (expired, or idle too long). */
export async function deleteStaleSessions(): Promise<void> {
  await query(
    `DELETE FROM sessions WHERE expires_at < NOW(3) OR last_seen_at < NOW(3) - INTERVAL ${IDLE_HOURS} HOUR`
  );
}
