import type { PoolConnection } from 'mysql2/promise';

import type {
  Build,
  Mentor,
  MentorChoice,
  MentorInbox,
  MentorRequest,
  MyMentors,
  Person,
  Question,
} from '@shared/mentor-api';
import {
  areaLabel,
  MAX_TOPIC_MENTORS,
  MENTOR_MESSAGES,
  type MentorKind,
  type MentorProfileInput,
} from '@shared/mentor-rules';

import { pool, query } from './db';
import { notify } from './notifications';

/** A rule the request broke. `status` is the HTTP status the route answers with. */
export class MentorError extends Error {
  constructor(
    readonly status: number,
    readonly field: string,
    message: string
  ) {
    super(message);
    this.name = 'MentorError';
  }
}

const notFound = () => new MentorError(404, 'form', MENTOR_MESSAGES.notFound);

interface PersonRow {
  id: number;
  first_name: string;
  last_name: string;
}

function toPerson(row: PersonRow, prefix = ''): Person {
  const r = row as unknown as Record<string, unknown>;
  const first = String(r[`${prefix}first_name`]);
  const last = String(r[`${prefix}last_name`]);
  return {
    id: Number(r[`${prefix}id`]),
    firstName: first,
    lastName: last,
    initials: `${first[0] ?? ''}${last[0] ?? ''}`.toUpperCase(),
  };
}

const fullName = (p: Person) => `${p.firstName} ${p.lastName}`;
const iso = (d: Date | string) => new Date(d).toISOString();

interface MentorRow extends PersonRow {
  profile_id: number;
  kind: MentorKind;
  area: string;
  bio: string;
  mentees: number;
  answered: number;
}

// Mentee and answer counts are cheap aggregates over indexed columns.
const mentorSelect = (extra = '') => `
  SELECT ${extra} mp.id AS profile_id, mp.kind, mp.area, mp.bio,
         u.id, u.first_name, u.last_name,
         (SELECT COUNT(*) FROM mentor_choices mc
           WHERE mc.mentor_profile_id = mp.id AND mc.status IN ('pending', 'accepted')) AS mentees,
         (SELECT COUNT(*) FROM mentor_questions q
           WHERE q.to_user_id = u.id AND q.answered_at IS NOT NULL) AS answered
    FROM mentor_profiles mp
    JOIN users u ON u.id = mp.user_id`;

function toMentor(row: MentorRow): Mentor {
  return {
    ...toPerson(row),
    profileId: Number(row.profile_id),
    kind: row.kind,
    area: row.area,
    bio: row.bio,
    mentees: Number(row.mentees),
    answered: Number(row.answered),
  };
}

export async function getPerson(userId: number): Promise<Person | null> {
  const rows = await query<PersonRow>('SELECT id, first_name, last_name FROM users WHERE id = ?', [
    userId,
  ]);
  return rows[0] ? toPerson(rows[0]) : null;
}

/** Active mentors, path mentors first, then by name. */
export async function listMentors(kind?: MentorKind): Promise<Mentor[]> {
  const rows = await query<MentorRow>(
    `${mentorSelect()}
      WHERE mp.active = 1 ${kind ? 'AND mp.kind = ?' : ''}
      ORDER BY mp.kind, mp.area, u.first_name, u.last_name`,
    kind ? [kind] : []
  );
  return rows.map(toMentor);
}

async function getMentor(profileId: number): Promise<(Mentor & { active: boolean }) | null> {
  const rows = await query<MentorRow & { active: number }>(
    `${mentorSelect('mp.active,')}
      WHERE mp.id = ?`,
    [profileId]
  );
  const row = rows[0];
  return row ? { ...toMentor(row), active: Number(row.active) === 1 } : null;
}

export async function myMentors(userId: number): Promise<MyMentors> {
  const choiceRows = await query<MentorRow & { choice_id: number; status: MentorChoice['status'] }>(
    `${mentorSelect('c.id AS choice_id, c.status,')}
      JOIN mentor_choices c ON c.mentor_profile_id = mp.id
     WHERE c.mentee_id = ? AND c.status IN ('pending', 'accepted')
     ORDER BY c.kind, c.created_at`,
    [userId]
  );
  const profiles = await query<{ id: number; kind: MentorKind; area: string; bio: string }>(
    'SELECT id, kind, area, bio FROM mentor_profiles WHERE user_id = ? AND active = 1 ORDER BY kind, area',
    [userId]
  );
  const recs = await query<
    PersonRow & { rec_id: number; kind: MentorKind; area: string; note: string }
  >(
    `SELECT r.id AS rec_id, r.kind, r.area, r.note, u.id, u.first_name, u.last_name
       FROM mentor_recommendations r
       JOIN users u ON u.id = r.from_user_id
      WHERE r.to_user_id = ? AND r.status = 'open'
      ORDER BY r.created_at DESC`,
    [userId]
  );
  return {
    choices: choiceRows.map((row) => ({
      id: Number(row.choice_id),
      kind: row.kind,
      status: row.status,
      mentor: toMentor(row),
    })),
    profiles: profiles.map((p) => ({ id: Number(p.id), kind: p.kind, area: p.area, bio: p.bio })),
    recommendations: recs.map((r) => ({
      id: Number(r.rec_id),
      from: toPerson(r),
      kind: r.kind,
      area: r.area,
      note: r.note,
    })),
  };
}

/** Opts in as a mentor for one area, or updates the bio of an existing offer. */
export async function saveProfile(userId: number, input: MentorProfileInput): Promise<number> {
  const { profileId, recs } = await inTransaction(async (c) => {
    // Same lock recommend() takes, so a recommendation can't slip in between this profile going
    // live and its open recommendations being marked accepted.
    await c.execute('SELECT id FROM users WHERE id = ? FOR UPDATE', [userId]);
    await c.execute(
      `INSERT INTO mentor_profiles (user_id, kind, area, bio) VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE bio = VALUES(bio), active = 1`,
      [userId, input.kind, input.area, input.bio]
    );
    const [rows] = (await c.execute(
      'SELECT id FROM mentor_profiles WHERE user_id = ? AND kind = ? AND area = ?',
      [userId, input.kind, input.area]
    )) as unknown as [{ id: number }[]];
    const [open] = (await c.execute(
      `SELECT id, from_user_id FROM mentor_recommendations
        WHERE to_user_id = ? AND kind = ? AND area = ? AND status = 'open'`,
      [userId, input.kind, input.area]
    )) as unknown as [{ id: number; from_user_id: number }[]];
    for (const rec of open) {
      await c.execute("UPDATE mentor_recommendations SET status = 'accepted' WHERE id = ?", [
        rec.id,
      ]);
    }
    return { profileId: Number(rows[0].id), recs: open };
  });

  // Anyone who recommended this person for this area hears that it worked.
  if (recs.length) {
    const me = (await getPerson(userId))!;
    for (const rec of recs) {
      await tell({
        userId: Number(rec.from_user_id),
        kind: 'mentor_joined',
        title: `${fullName(me)} is now a ${areaLabel(input.kind, input.area)} mentor`,
        detail: 'Thanks for the recommendation',
        link: '/mentors',
      });
    }
  }
  return profileId;
}

/** Stops offering one area. Mentees who chose it are released. */
export async function removeProfile(userId: number, profileId: number): Promise<void> {
  const rows = await query<{ id: number }>(
    'SELECT id FROM mentor_profiles WHERE id = ? AND user_id = ? AND active = 1',
    [profileId, userId]
  );
  if (!rows[0]) throw notFound();
  // One transaction, so a choice can't land between the profile going inactive and its
  // choices ending (chooseMentor re-checks the profile under a shared lock).
  await inTransaction(async (c) => {
    await c.execute('UPDATE mentor_profiles SET active = 0 WHERE id = ?', [profileId]);
    await c.execute(
      "UPDATE mentor_choices SET status = 'ended' WHERE mentor_profile_id = ? AND status IN ('pending', 'accepted')",
      [profileId]
    );
  });
}

/**
 * Sends a notification for a change that has already been saved. A failure here is logged, not
 * thrown: the change itself worked, and a 500 would make the user retry something that succeeded.
 */
async function tell(input: Parameters<typeof notify>[0]): Promise<void> {
  try {
    await notify(input);
  } catch (error) {
    const { name, code } = error as Error & { code?: string };
    console.error('Notification failed:', input.kind, `user ${input.userId}`, name, code ?? '');
  }
}

async function inTransaction<T>(work: (c: PoolConnection) => Promise<T>): Promise<T> {
  const connection = await pool.getConnection();
  try {
    // Each transaction here first locks the user rows it is about, which already serializes the
    // checks. READ COMMITTED skips InnoDB's gap locks, which would otherwise make two different
    // users' inserts into the same empty index range deadlock each other.
    await connection.query('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

/**
 * Chooses a mentor. A new path mentor replaces the old one; topic mentors are capped. The mentor
 * gets a notification. `pathId` is the mentee's own path and must match a path mentor's area.
 *
 * The chosen path still lives in the browser (session localStorage), so `pathId` is what the
 * client says it is: this check keeps honest clients consistent but is not a security boundary.
 * Once the path is stored on the account, read it here instead of trusting the request.
 */
export async function chooseMentor(
  menteeId: number,
  profileId: number,
  pathId: string | null
): Promise<number> {
  const mentor = await getMentor(profileId);
  if (!mentor || !mentor.active) throw notFound();
  if (mentor.id === menteeId) throw new MentorError(400, 'form', MENTOR_MESSAGES.self);
  if (mentor.kind === 'path' && mentor.area !== pathId) {
    throw new MentorError(400, 'form', MENTOR_MESSAGES.otherPath);
  }

  const choiceId = await inTransaction(async (c) => {
    // Lock the mentee's own row first: it always exists, so two quick clicks queue here instead
    // of both taking gap locks on an empty choice list and deadlocking on the insert.
    await c.execute('SELECT id FROM users WHERE id = ? FOR UPDATE', [menteeId]);
    // Re-check the profile under a shared lock, so a mentor stepping down at the same moment
    // either happens first (and this 404s) or waits and then ends this choice too.
    const [profile] = (await c.execute(
      'SELECT active FROM mentor_profiles WHERE id = ? LOCK IN SHARE MODE',
      [profileId]
    )) as unknown as [{ active: number }[]];
    if (!profile[0]?.active) throw notFound();
    const [active] = (await c.execute(
      `SELECT id, mentor_profile_id, kind FROM mentor_choices
        WHERE mentee_id = ? AND status IN ('pending', 'accepted')
        FOR UPDATE`,
      [menteeId]
    )) as unknown as [{ id: number; mentor_profile_id: number; kind: MentorKind }[]];

    if (active.some((a) => Number(a.mentor_profile_id) === profileId)) {
      throw new MentorError(409, 'form', MENTOR_MESSAGES.duplicate);
    }
    if (mentor.kind === 'path') {
      await c.execute(
        "UPDATE mentor_choices SET status = 'ended' WHERE mentee_id = ? AND kind = 'path' AND status IN ('pending', 'accepted')",
        [menteeId]
      );
    } else if (active.filter((a) => a.kind === 'topic').length >= MAX_TOPIC_MENTORS) {
      throw new MentorError(409, 'form', MENTOR_MESSAGES.topicCap);
    }

    const [result] = (await c.execute(
      'INSERT INTO mentor_choices (mentee_id, mentor_profile_id, kind) VALUES (?, ?, ?)',
      [menteeId, profileId, mentor.kind]
    )) as unknown as [{ insertId: number }];
    return Number(result.insertId);
  });

  // Notified after the commit: the notification's key on the mentor's user row would otherwise
  // wait on that row while we hold ours, and two people picking each other would deadlock.
  // Best effort: skip it only if the choice was already ended (the mentor stepped down or the
  // mentee dropped them). An accept or decline that beat us here still gets the record.
  const [still] = await query<{ id: number }>(
    "SELECT id FROM mentor_choices WHERE id = ? AND status <> 'ended'",
    [choiceId]
  );
  if (!still) return choiceId;
  const mentee = (await getPerson(menteeId))!;
  await tell({
    userId: mentor.id,
    kind: 'mentor_request',
    title: `${fullName(mentee)} picked you as their ${mentor.kind} mentor`,
    detail: `${areaLabel(mentor.kind, mentor.area)} · accept or decline`,
    link: '/mentors?tab=inbox',
  });
  return choiceId;
}

/** The mentee drops a mentor. */
export async function endChoice(menteeId: number, choiceId: number): Promise<void> {
  const rows = await query<{ id: number }>(
    "SELECT id FROM mentor_choices WHERE id = ? AND mentee_id = ? AND status IN ('pending', 'accepted')",
    [choiceId, menteeId]
  );
  if (!rows[0]) throw notFound();
  // Only an active choice ends: the mentor may have declined it since the SELECT above.
  const updated = (await query(
    "UPDATE mentor_choices SET status = 'ended' WHERE id = ? AND status IN ('pending', 'accepted')",
    [choiceId]
  )) as unknown as { affectedRows: number };
  if (!updated.affectedRows) throw notFound();
}

/** The mentor accepts or declines a pending request; the mentee is told either way. */
export async function respondToChoice(
  mentorUserId: number,
  choiceId: number,
  accept: boolean
): Promise<void> {
  const rows = await query<{ mentee_id: number; kind: MentorKind; area: string }>(
    `SELECT c.mentee_id, mp.kind, mp.area
       FROM mentor_choices c
       JOIN mentor_profiles mp ON mp.id = c.mentor_profile_id
      WHERE c.id = ? AND mp.user_id = ? AND c.status = 'pending'`,
    [choiceId, mentorUserId]
  );
  const row = rows[0];
  if (!row) throw notFound();
  // Only a still-pending request changes: the mentee may have ended it since the SELECT above.
  const updated = (await query(
    "UPDATE mentor_choices SET status = ? WHERE id = ? AND status = 'pending'",
    [accept ? 'accepted' : 'declined', choiceId]
  )) as unknown as { affectedRows: number };
  if (!updated.affectedRows) throw notFound();
  const mentor = (await getPerson(mentorUserId))!;
  await tell({
    userId: Number(row.mentee_id),
    kind: 'mentor_response',
    title: `${fullName(mentor)} ${accept ? 'accepted' : 'declined'} your mentor request`,
    detail: areaLabel(row.kind, row.area),
    link: '/mentors',
  });
}

interface BuildRow extends PersonRow {
  build_id: number;
  title: string;
  context: string;
  created_at: Date;
}

/** Recent builds by colleagues, newest first. */
export async function listBuilds(limit = 8): Promise<Build[]> {
  const rows = await query<BuildRow>(
    `SELECT b.id AS build_id, b.title, b.context, b.created_at, u.id, u.first_name, u.last_name
       FROM builds b
       JOIN users u ON u.id = b.user_id
      ORDER BY b.created_at DESC, b.id DESC
      LIMIT ${Number(limit)}`
  );
  return rows.map((r) => ({
    id: Number(r.build_id),
    title: r.title,
    context: r.context,
    by: toPerson(r),
    createdAt: iso(r.created_at),
  }));
}

export interface NewQuestion {
  toUserId: number;
  buildId: number | null;
  subject: string | null;
  body: string;
}

/** Sends a question to a colleague, optionally about one of their builds. */
export async function askQuestion(fromUserId: number, input: NewQuestion): Promise<number> {
  if (input.toUserId === fromUserId) throw new MentorError(400, 'form', MENTOR_MESSAGES.self);
  const to = await getPerson(input.toUserId);
  if (!to) throw notFound();

  let subject = input.subject || 'General question';
  if (input.buildId !== null) {
    const builds = await query<{ title: string }>(
      'SELECT title FROM builds WHERE id = ? AND user_id = ?',
      [input.buildId, input.toUserId]
    );
    if (!builds[0]) throw notFound();
    subject = builds[0].title;
  }

  const result = (await query(
    'INSERT INTO mentor_questions (from_user_id, to_user_id, build_id, subject, body) VALUES (?, ?, ?, ?, ?)',
    [fromUserId, input.toUserId, input.buildId, subject, input.body]
  )) as unknown as { insertId: number };

  const from = (await getPerson(fromUserId))!;
  await tell({
    userId: input.toUserId,
    kind: 'question',
    title:
      input.buildId === null
        ? `${fullName(from)} sent you a question`
        : `${fullName(from)} asked about ${subject}`,
    detail: input.body,
    link: '/mentors?tab=inbox',
  });
  return Number(result.insertId);
}

/** Answers a question sent to this user; the asker is notified. */
export async function answerQuestion(
  userId: number,
  questionId: number,
  answer: string
): Promise<void> {
  const rows = await query<{ from_user_id: number; subject: string }>(
    'SELECT from_user_id, subject FROM mentor_questions WHERE id = ? AND to_user_id = ?',
    [questionId, userId]
  );
  const row = rows[0];
  if (!row) throw notFound();
  // Answers are final: a retry or a second tab must not overwrite one or notify twice.
  const updated = (await query(
    'UPDATE mentor_questions SET answer = ?, answered_at = NOW(3) WHERE id = ? AND answered_at IS NULL',
    [answer, questionId]
  )) as unknown as { affectedRows: number };
  if (!updated.affectedRows) throw new MentorError(409, 'answer', MENTOR_MESSAGES.answered);
  const me = (await getPerson(userId))!;
  await tell({
    userId: Number(row.from_user_id),
    kind: 'answer',
    title: `${fullName(me)} answered your question`,
    detail: row.subject,
    link: '/mentors?tab=asked',
  });
}

interface QuestionRow {
  id: number;
  subject: string;
  body: string;
  answer: string | null;
  created_at: Date;
  answered_at: Date | null;
  f_id: number;
  f_first_name: string;
  f_last_name: string;
  t_id: number;
  t_first_name: string;
  t_last_name: string;
}

const QUESTION_SELECT = `
  SELECT q.id, q.subject, q.body, q.answer, q.created_at, q.answered_at,
         f.id AS f_id, f.first_name AS f_first_name, f.last_name AS f_last_name,
         t.id AS t_id, t.first_name AS t_first_name, t.last_name AS t_last_name
    FROM mentor_questions q
    JOIN users f ON f.id = q.from_user_id
    JOIN users t ON t.id = q.to_user_id`;

function toQuestion(r: QuestionRow): Question {
  return {
    id: Number(r.id),
    from: toPerson(r as unknown as PersonRow, 'f_'),
    to: toPerson(r as unknown as PersonRow, 't_'),
    subject: r.subject,
    body: r.body,
    answer: r.answer,
    createdAt: iso(r.created_at),
    answeredAt: r.answered_at ? iso(r.answered_at) : null,
  };
}

/** Requests and questions sent to this user, and the questions they asked. */
export async function inbox(userId: number): Promise<MentorInbox> {
  const requestRows = await query<
    PersonRow & {
      choice_id: number;
      kind: MentorKind;
      area: string;
      status: MentorRequest['status'];
      created_at: Date;
    }
  >(
    `SELECT c.id AS choice_id, c.status, c.created_at, mp.kind, mp.area,
            u.id, u.first_name, u.last_name
       FROM mentor_choices c
       JOIN mentor_profiles mp ON mp.id = c.mentor_profile_id
       JOIN users u ON u.id = c.mentee_id
      WHERE mp.user_id = ? AND c.status IN ('pending', 'accepted')
      ORDER BY c.status = 'pending' DESC, c.created_at DESC`,
    [userId]
  );
  const questions = await query<QuestionRow>(
    `${QUESTION_SELECT}
      WHERE q.to_user_id = ?
      ORDER BY q.answered_at IS NULL DESC, q.created_at DESC
      LIMIT 50`,
    [userId]
  );
  const asked = await query<QuestionRow>(
    `${QUESTION_SELECT}
      WHERE q.from_user_id = ?
      ORDER BY q.created_at DESC
      LIMIT 50`,
    [userId]
  );
  return {
    requests: requestRows.map((r) => ({
      id: Number(r.choice_id),
      kind: r.kind,
      area: r.area,
      status: r.status,
      mentee: toPerson(r),
      createdAt: iso(r.created_at),
    })),
    questions: questions.map(toQuestion),
    asked: asked.map(toQuestion),
  };
}

export interface NewRecommendation {
  toUserId: number;
  kind: MentorKind;
  area: string;
  note: string;
}

/** Suggests a colleague become a mentor; they get a notification with a prefilled opt-in link. */
export async function recommend(fromUserId: number, input: NewRecommendation): Promise<number> {
  if (input.toUserId === fromUserId) throw new MentorError(400, 'form', MENTOR_MESSAGES.self);
  const to = await getPerson(input.toUserId);
  if (!to) throw notFound();
  const recommendationId = await inTransaction(async (c) => {
    // Lock both people's rows, lowest id first, so a double submit queues behind the first and
    // two colleagues recommending each other can't deadlock.
    await c.execute('SELECT id FROM users WHERE id IN (?, ?) ORDER BY id FOR UPDATE', [
      fromUserId,
      input.toUserId,
    ]);
    // No repeat nudges: skip when they already mentor this area or you already suggested it.
    const [mentors] = (await c.execute(
      'SELECT id FROM mentor_profiles WHERE user_id = ? AND kind = ? AND area = ? AND active = 1',
      [input.toUserId, input.kind, input.area]
    )) as unknown as [{ id: number }[]];
    if (mentors[0]) throw new MentorError(409, 'form', MENTOR_MESSAGES.alreadyMentors);
    const [sent] = (await c.execute(
      `SELECT id FROM mentor_recommendations
        WHERE from_user_id = ? AND to_user_id = ? AND kind = ? AND area = ? AND status = 'open'`,
      [fromUserId, input.toUserId, input.kind, input.area]
    )) as unknown as [{ id: number }[]];
    if (sent[0]) throw new MentorError(409, 'form', MENTOR_MESSAGES.alreadyRecommended);
    const [result] = (await c.execute(
      'INSERT INTO mentor_recommendations (from_user_id, to_user_id, kind, area, note) VALUES (?, ?, ?, ?, ?)',
      [fromUserId, input.toUserId, input.kind, input.area, input.note]
    )) as unknown as [{ insertId: number }];
    return Number(result.insertId);
  });
  const from = (await getPerson(fromUserId))!;
  const params = new URLSearchParams({ tab: 'become', kind: input.kind, area: input.area });
  await tell({
    userId: input.toUserId,
    kind: 'recommendation',
    title: `${fullName(from)} thinks you'd be a great ${areaLabel(input.kind, input.area)} mentor`,
    detail: input.note || 'Tap to set up your mentor profile',
    link: `/mentors?${params.toString()}`,
  });
  return recommendationId;
}

/** People search for the recommend form: names only, never emails. */
export async function searchPeople(userId: number, term: string): Promise<Person[]> {
  const like = `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  const rows = await query<PersonRow>(
    `SELECT id, first_name, last_name
       FROM users
      WHERE id <> ?
        AND (first_name LIKE ? OR last_name LIKE ? OR username LIKE ?
             OR CONCAT(first_name, ' ', last_name) LIKE ?)
      ORDER BY first_name, last_name
      LIMIT 8`,
    [userId, like, like, like, like]
  );
  return rows.map((r) => toPerson(r));
}
