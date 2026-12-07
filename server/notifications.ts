import { query } from './db';

export type NotificationKind =
  'mentor_request' | 'mentor_response' | 'question' | 'answer' | 'recommendation' | 'mentor_joined';

export interface Notification {
  id: number;
  kind: NotificationKind;
  title: string;
  detail: string;
  link: string;
  unread: boolean;
  createdAt: string;
}

interface NotificationRow {
  id: number;
  kind: NotificationKind;
  title: string;
  detail: string;
  link: string;
  read_at: Date | null;
  created_at: Date;
}

export interface NewNotification {
  userId: number;
  kind: NotificationKind;
  title: string;
  detail?: string;
  link: string;
}

const clip = (text: string, max: number) =>
  text.length > max ? `${text.slice(0, max - 1)}…` : text;

/**
 * Adds a notification, on its own and after the change it is about has been saved. Not inside a
 * transaction that locks user rows: its key on the recipient's row would wait on that lock, and
 * two people acting on each other at once would deadlock.
 */
export async function notify(input: NewNotification): Promise<void> {
  const sql =
    'INSERT INTO notifications (user_id, kind, title, detail, link) VALUES (?, ?, ?, ?, ?)';
  const params = [
    input.userId,
    input.kind,
    clip(input.title, 160),
    clip(input.detail ?? '', 200),
    clip(input.link, 200),
  ];
  await query(sql, params);
}

/** A user's notifications, newest first. */
export async function listNotifications(userId: number, limit = 30): Promise<Notification[]> {
  const rows = await query<NotificationRow>(
    `SELECT id, kind, title, detail, link, read_at, created_at
       FROM notifications
      WHERE user_id = ?
      ORDER BY created_at DESC, id DESC
      LIMIT ${Number(limit)}`,
    [userId]
  );
  return rows.map((r) => ({
    id: Number(r.id),
    kind: r.kind,
    title: r.title,
    detail: r.detail,
    link: r.link,
    unread: r.read_at === null,
    createdAt: new Date(r.created_at).toISOString(),
  }));
}

/** Marks one of the user's notifications read. Another user's id is silently ignored. */
export async function markRead(userId: number, id: number): Promise<void> {
  await query(
    'UPDATE notifications SET read_at = NOW(3) WHERE id = ? AND user_id = ? AND read_at IS NULL',
    [id, userId]
  );
}

export async function markAllRead(userId: number): Promise<void> {
  await query('UPDATE notifications SET read_at = NOW(3) WHERE user_id = ? AND read_at IS NULL', [
    userId,
  ]);
}
