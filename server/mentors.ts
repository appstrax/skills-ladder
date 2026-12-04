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
  await query(
    `INSERT INTO mentor_profiles (user_id, kind, area, bio) VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE bio = VALUES(bio), active = 1`,
    [userId, input.kind, input.area, input.bio]
  );
  const [row] = await query<{ id: number }>(
    'SELECT id FROM mentor_profiles WHERE user_id = ? AND kind = ? AND area = ?',
    [userId, input.kind, input.area]
  );

  // Anyone who recommended this person for this area hears that it worked.
  const recs = await query<{ id: number; from_user_id: number }>(
    `SELECT id, from_user_id FROM mentor_recommendations
      WHERE to_user_id = ? AND kind = ? AND area = ? AND status = 'open'`,
    [userId, input.kind, input.area]
  );
  if (recs.length) {
    const me = (await getPerson(userId))!;
    for (const rec of recs) {
      await query("UPDATE mentor_recommendations SET status = 'accepted' WHERE id = ?", [rec.id]);
      await notify({
        userId: Number(rec.from_user_id),
        kind: 'mentor_joined',
        title: `${fullName(me)} is now a ${areaLabel(input.kind, input.area)} mentor`,
        detail: 'Thanks for the recommendation',
        link: '/mentors',
      });
    }
  }
  return Number(row.id);
}

/** Stops offering one area. Mentees who chose it are released. */
export async function removeProfile(userId: number, profileId: number): Promise<void> {
  const rows = await query<{ id: number }>(
    'SELECT id FROM mentor_profiles WHERE id = ? AND user_id = ? AND active = 1',
    [profileId, userId]
  );
  if (!rows[0]) throw notFound();
  await query('UPDATE mentor_profiles SET active = 0 WHERE id = ?', [profileId]);
  await query(
    "UPDATE mentor_choices SET status = 'ended' WHERE mentor_profile_id = ? AND status IN ('pending', 'accepted')",
    [profileId]
  );
}

async function inTransaction<T>(work: (c: PoolConnection) => Promise<T>): Promise<T> {
  const connection = await pool.getConnection();
  try {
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
    // Lock this mentee's active choices so two quick clicks cannot both pass the checks.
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

    const mentee = (await getPerson(menteeId))!;
    const label = areaLabel(mentor.kind, mentor.area);
    await notify(
      {
        userId: mentor.id,
        kind: 'mentor_request',
        title: `${fullName(mentee)} picked you as their ${mentor.kind} mentor`,
        detail: `${label} · accept or decline`,
        link: '/mentors?tab=inbox',
      },
      c
    );
    return Number(result.insertId);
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
  await query("UPDATE mentor_choices SET status = 'ended' WHERE id = ?", [choiceId]);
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
  await query('UPDATE mentor_choices SET status = ? WHERE id = ?', [
    accept ? 'accepted' : 'declined',
    choiceId,
  ]);
  const mentor = (await getPerson(mentorUserId))!;
  await notify({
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
  await notify({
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
  await query('UPDATE mentor_questions SET answer = ?, answered_at = NOW(3) WHERE id = ?', [
    answer,
    questionId,
  ]);
  const me = (await getPerson(userId))!;
  await notify({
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
  const result = (await query(
    'INSERT INTO mentor_recommendations (from_user_id, to_user_id, kind, area, note) VALUES (?, ?, ?, ?, ?)',
    [fromUserId, input.toUserId, input.kind, input.area, input.note]
  )) as unknown as { insertId: number };
  const from = (await getPerson(fromUserId))!;
  const params = new URLSearchParams({ tab: 'become', kind: input.kind, area: input.area });
  await notify({
    userId: input.toUserId,
    kind: 'recommendation',
    title: `${fullName(from)} thinks you'd be a great ${areaLabel(input.kind, input.area)} mentor`,
    detail: input.note || 'Tap to set up your mentor profile',
    link: `/mentors?${params.toString()}`,
  });
  return Number(result.insertId);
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
