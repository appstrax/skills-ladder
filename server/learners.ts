import { courseXp } from '@shared/catalogue';
import { COMPANY_COURSE_XP, FEED_XP, MAX_FEED_XP_PER_DAY } from '@shared/learner-api';
import type {
  AdminDecision,
  ChoosePath,
  CompletionClaim,
  CompletionReview,
  CourseRecord,
  EnrolmentRequest,
  LearnerSnapshot,
  NewCompletionProof,
  PastDecision,
  ProfileChange,
  RequestReview,
  ReviewQueue,
} from '@shared/learner-api';

import { findCourse, readCatalogue, startingProgress } from './catalogue';
import { query, transaction, type Tx } from './db';

// Learner progress: what each learner has done, and the requests and completions admins review.
// Request and completion rows are never overwritten by a new submission; the latest row per
// learner and course is the current one, and earlier decided rows are its history.

/** A rule the learner's request broke; `message` is fit to show. */
export class LearnerRuleError extends Error {}

const day = (value: Date | string | null): string | null =>
  value === null ? null : new Date(value).toISOString().slice(0, 10);
const iso = (value: Date | string): string => new Date(value).toISOString();

/** "First Last" of the deciding admin, joined as `admin_name`. */
const ADMIN_NAME = `TRIM(CONCAT(a.first_name, ' ', a.last_name))`;

function decisionOf(row: {
  decided_at: Date | null;
  admin_name: string | null;
  note: string;
}): AdminDecision | null {
  return row.decided_at
    ? { by: row.admin_name || 'A former admin', at: iso(row.decided_at), note: row.note }
    : null;
}

/** Groups rows by course in id order: the last is current, decided earlier ones are history. */
function latestWithHistory<R extends { course_id: string; user_id: number }>(
  rows: R[],
  past: (row: R) => PastDecision | null
): { current: R; history: PastDecision[] }[] {
  const groups = new Map<string, R[]>();
  for (const row of rows) {
    const key = `${row.user_id}:${row.course_id}`;
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  return [...groups.values()].map((group) => ({
    current: group[group.length - 1],
    history: group.slice(0, -1).flatMap((r) => past(r) ?? []),
  }));
}

// ---- reading ------------------------------------------------------------------------------

interface ProfileRow {
  personality_code: string | null;
  personality_close_code: string | null;
  character_id: string | null;
  path_id: string | null;
  path_chosen: number;
  onboarded: number;
  bonus_xp: number;
  daily_done_on: Date | null;
}

interface RecordRow {
  course_id: string;
  title: string;
  xp: number;
  progress: number;
  finished_on: Date | null;
}

interface RequestRow {
  id: number;
  user_id: number;
  course_id: string;
  course_title: string;
  course_xp: number;
  reason: string;
  preferred_start: string;
  requested_at: Date;
  status: EnrolmentRequest['status'];
  decided_at: Date | null;
  note: string;
  admin_name: string | null;
  learner_name: string;
}

interface CompletionRow {
  id: number;
  user_id: number;
  course_id: string;
  proof_kind: 'link' | 'file';
  proof_url: string | null;
  proof_name: string | null;
  proof_type: string | null;
  submitted_at: Date;
  status: CompletionClaim['status'];
  decided_at: Date | null;
  note: string;
  admin_name: string | null;
  learner_name: string;
  course_title: string | null;
  course_xp: number | null;
}

const REQUEST_SELECT = `
  SELECT r.id, r.user_id, r.course_id, r.course_title, r.course_xp, r.reason, r.preferred_start,
         r.requested_at, r.status, r.decided_at, r.decision_note AS note,
         ${ADMIN_NAME} AS admin_name, TRIM(CONCAT(u.first_name, ' ', u.last_name)) AS learner_name
    FROM enrolment_requests r
    JOIN users u ON u.id = r.user_id
    LEFT JOIN users a ON a.id = r.decided_by`;

const COMPLETION_SELECT = `
  SELECT c.id, c.user_id, c.course_id, c.proof_kind, c.proof_url, c.proof_name, c.proof_type,
         c.submitted_at, c.status, c.reviewed_at AS decided_at, c.review_note AS note,
         ${ADMIN_NAME} AS admin_name, TRIM(CONCAT(u.first_name, ' ', u.last_name)) AS learner_name,
         cr.title AS course_title, cr.xp AS course_xp
    FROM course_completions c
    JOIN users u ON u.id = c.user_id
    LEFT JOIN users a ON a.id = c.reviewed_by
    LEFT JOIN course_records cr ON cr.user_id = c.user_id AND cr.course_id = c.course_id`;

const pastRequest = (r: RequestRow): PastDecision | null => {
  const d = decisionOf(r);
  return d && r.status !== 'pending' ? { ...d, outcome: r.status } : null;
};
const pastCompletion = (c: CompletionRow): PastDecision | null => {
  const d = decisionOf(c);
  return d && c.status !== 'pending' ? { ...d, outcome: c.status } : null;
};

function proofOf(c: CompletionRow): CompletionClaim['proof'] {
  return c.proof_kind === 'link'
    ? { kind: 'link', url: c.proof_url ?? '' }
    : { kind: 'file', name: c.proof_name ?? 'certificate', type: c.proof_type ?? '' };
}

function toRequest(current: RequestRow, history: PastDecision[]): EnrolmentRequest {
  return {
    id: Number(current.id),
    courseId: current.course_id,
    reason: current.reason,
    start: current.preferred_start,
    requestedOn: day(current.requested_at)!,
    status: current.status,
    decision: decisionOf(current),
    history,
  };
}

function toClaim(current: CompletionRow, history: PastDecision[]): CompletionClaim {
  return {
    id: Number(current.id),
    status: current.status,
    submittedAt: iso(current.submitted_at),
    proof: proofOf(current),
    review: decisionOf(current),
    history,
  };
}

/** Everything stored about one learner; an empty climb when they have no profile yet. */
export async function snapshot(userId: number): Promise<LearnerSnapshot> {
  const [profiles, company, signoffs, seeded, records, requests, completions] = await Promise.all([
    query<ProfileRow>('SELECT * FROM learner_profiles WHERE user_id = ?', [userId]),
    query<{ course_id: string }>(
      'SELECT course_id FROM learner_company_courses WHERE user_id = ? ORDER BY done_at, course_id',
      [userId]
    ),
    query<{ milestone_id: string }>(
      'SELECT milestone_id FROM learner_signoffs WHERE user_id = ? ORDER BY signed_at, milestone_id',
      [userId]
    ),
    query<{ path_id: string }>(
      'SELECT path_id FROM learner_seeded_paths WHERE user_id = ? ORDER BY path_id',
      [userId]
    ),
    query<RecordRow>(
      'SELECT course_id, title, xp, progress, finished_on FROM course_records WHERE user_id = ?',
      [userId]
    ),
    query<RequestRow>(`${REQUEST_SELECT} WHERE r.user_id = ? ORDER BY r.id`, [userId]),
    query<CompletionRow>(`${COMPLETION_SELECT} WHERE c.user_id = ? ORDER BY c.id`, [userId]),
  ]);
  const p = profiles[0];
  const claims = new Map(
    latestWithHistory(completions, pastCompletion).map(({ current, history }) => [
      current.course_id,
      toClaim(current, history),
    ])
  );
  const courseRecords: Record<string, CourseRecord> = {};
  for (const r of records) {
    const claim = claims.get(r.course_id);
    courseRecords[r.course_id] = {
      title: r.title,
      xp: Number(r.xp),
      progress: Number(r.progress),
      finishedOn: day(r.finished_on),
      ...(claim ? { completion: claim } : {}),
    };
  }
  return {
    personality: p?.personality_code
      ? { code: p.personality_code, closeCode: p.personality_close_code }
      : null,
    characterId: p?.character_id ?? null,
    pathId: p?.path_id ?? null,
    pathChosen: !!p?.path_chosen,
    onboarded: !!p?.onboarded,
    bonusXp: Number(p?.bonus_xp ?? 0),
    dailyDoneOn: day(p?.daily_done_on ?? null),
    companyDone: company.map((c) => c.course_id),
    courseRecords,
    enrolmentRequests: latestWithHistory(requests, pastRequest).map(({ current, history }) =>
      toRequest(current, history)
    ),
    signedOff: signoffs.map((s) => s.milestone_id),
    seededPaths: seeded.map((s) => s.path_id),
  };
}

// ---- learner changes ----------------------------------------------------------------------

/**
 * Makes the learner's profile row if it's missing. Run it before a transaction, on its own:
 * two transactions inserting the same new row can deadlock each other.
 */
async function ensureProfile(userId: number, tx?: Tx): Promise<void> {
  const sql = 'INSERT IGNORE INTO learner_profiles (user_id) VALUES (?)';
  await (tx ? tx.execute(sql, [userId]) : query(sql, [userId]));
}

/** The Monday (YYYY-MM-DD) of the UTC week a YYYY-MM-DD date falls in. */
function mondayOf(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

export async function updateProfile(userId: number, change: ProfileChange): Promise<void> {
  await ensureProfile(userId);
  await transaction(async (tx) => {
    const sets: string[] = [];
    const params: (string | number | null)[] = [];
    if (change.personality !== undefined) {
      sets.push('personality_code = ?', 'personality_close_code = ?');
      params.push(change.personality?.code ?? null, change.personality?.closeCode ?? null);
    }
    if (change.characterId !== undefined) {
      sets.push('character_id = ?');
      params.push(change.characterId);
    }
    if (change.onboarded !== undefined) {
      sets.push('onboarded = ?');
      params.push(change.onboarded ? 1 : 0);
    }
    if (sets.length) {
      await tx.execute(`UPDATE learner_profiles SET ${sets.join(', ')} WHERE user_id = ?`, [
        ...params,
        userId,
      ]);
    }
    // XP the server can count itself: once per company course, once per challenge day.
    for (const courseId of change.companyDone ?? []) {
      const [added] = (await tx.execute(
        'INSERT IGNORE INTO learner_company_courses (user_id, course_id) VALUES (?, ?)',
        [userId, courseId]
      )) as unknown as [{ affectedRows: number }];
      if (added.affectedRows) {
        await tx.execute('UPDATE learner_profiles SET bonus_xp = bonus_xp + ? WHERE user_id = ?', [
          COMPANY_COURSE_XP,
          userId,
        ]);
      }
    }
    const today = new Date().toISOString().slice(0, 10);
    if (change.dailyDone) {
      // The weekly challenge pays once per UTC week: the date of the last one must be before it.
      await tx.execute(
        `UPDATE learner_profiles SET bonus_xp = bonus_xp + ?, daily_done_on = ?
          WHERE user_id = ? AND (daily_done_on IS NULL OR daily_done_on < ?)`,
        [change.dailyDone.xp, today, userId, mondayOf(today)]
      );
    }
    if (change.feedXp) {
      // Up to the day's cap. MySQL assigns left to right, so bonus_xp reads the old feed_xp.
      const xp = FEED_XP[change.feedXp];
      await tx.execute(
        `UPDATE learner_profiles SET
            bonus_xp = bonus_xp + GREATEST(0, LEAST(?, ? - IF(feed_xp_on <=> ?, feed_xp, 0))),
            feed_xp = LEAST(?, IF(feed_xp_on <=> ?, feed_xp, 0) + ?),
            feed_xp_on = ?
          WHERE user_id = ?`,
        [xp, MAX_FEED_XP_PER_DAY, today, MAX_FEED_XP_PER_DAY, today, xp, today, userId]
      );
    }
  });
}

/**
 * Picks a path. A learner's first path gets its placeholder progress, once: the seed comes from
 * the browser, so it's only trusted for a new learner's starting point.
 */
export async function choosePath(userId: number, input: ChoosePath): Promise<void> {
  const catalogue = await readCatalogue();
  const ladder = catalogue.paths.find((p) => p.id === input.pathId);
  if (!ladder) throw new LearnerRuleError('That career path doesn’t exist.');
  const seed = startingProgress(ladder, new Map(catalogue.courses.map((c) => [c.id, c])));
  await ensureProfile(userId);
  await transaction(async (tx) => {
    await tx.execute('UPDATE learner_profiles SET path_id = ?, path_chosen = 1 WHERE user_id = ?', [
      input.pathId,
      userId,
    ]);
    const [earlier] = (await tx.execute(
      'SELECT path_id FROM learner_seeded_paths WHERE user_id = ? LIMIT 1',
      [userId]
    )) as unknown as [{ path_id: string }[]];
    if (earlier[0]) return;
    await tx.execute('INSERT INTO learner_seeded_paths (user_id, path_id) VALUES (?, ?)', [
      userId,
      input.pathId,
    ]);
    // The learner's own records win over the seed.
    for (const r of seed.records) {
      await tx.execute(
        `INSERT IGNORE INTO course_records (user_id, course_id, title, xp, progress)
         VALUES (?, ?, ?, ?, ?)`,
        [userId, r.courseId, r.title, r.xp, r.progress]
      );
    }
    for (const id of seed.reached) {
      await tx.execute(
        'INSERT IGNORE INTO learner_signoffs (user_id, milestone_id) VALUES (?, ?)',
        [userId, id]
      );
    }
  });
}

/** A catalogue course the learner may ask for or start; its title and XP come from here. */
async function catalogueCourse(courseId: string) {
  const course = await findCourse(courseId);
  if (!course) throw new LearnerRuleError('That course isn’t in the catalogue.');
  return course;
}

/**
 * Starts a course: a record at 0%. Does nothing when there's one already. A paid course starts
 * only when an admin approves its request, which starts it for the learner.
 */
export async function startCourse(userId: number, courseId: string): Promise<void> {
  const course = await catalogueCourse(courseId);
  const latest = await query<{ status: string }>(
    `SELECT status FROM enrolment_requests WHERE user_id = ? AND course_id = ?
      ORDER BY id DESC LIMIT 1`,
    [userId, courseId]
  );
  if (latest[0]?.status === 'pending') {
    throw new LearnerRuleError('Wait for an admin to approve this course.');
  }
  if (latest[0]?.status === 'denied') {
    throw new LearnerRuleError('This course wasn’t approved. Ask again to take it.');
  }
  if (course.price > 0 && latest[0]?.status !== 'approved') {
    throw new LearnerRuleError('Ask to enrol first: an admin approves paid courses.');
  }
  await query(
    'INSERT IGNORE INTO course_records (user_id, course_id, title, xp) VALUES (?, ?, ?, ?)',
    [userId, courseId, course.title, courseXp(course.weight)]
  );
}

export async function requestEnrolment(
  userId: number,
  input: { courseId: string; reason: string; start: string }
): Promise<void> {
  const course = await catalogueCourse(input.courseId);
  // Two requests at once queue up on the learner's profile row rather than deadlock on the
  // (possibly empty) range of request rows. The row is made first, on its own, so creating it
  // can't deadlock either.
  await ensureProfile(userId);
  await transaction(async (tx) => {
    await tx.execute('SELECT user_id FROM learner_profiles WHERE user_id = ? FOR UPDATE', [userId]);
    const [rows] = (await tx.execute(
      `SELECT status FROM enrolment_requests WHERE user_id = ? AND course_id = ?
        ORDER BY id DESC LIMIT 1 FOR UPDATE`,
      [userId, input.courseId]
    )) as unknown as [{ status: string }[]];
    if (rows[0]?.status === 'pending') {
      throw new LearnerRuleError('You already asked for this course.');
    }
    if (rows[0]?.status === 'approved') {
      throw new LearnerRuleError('This course is already approved.');
    }
    await tx.execute(
      `INSERT INTO enrolment_requests
         (user_id, course_id, course_title, course_xp, reason, preferred_start)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [userId, input.courseId, course.title, courseXp(course.weight), input.reason, input.start]
    );
  });
}

/** Withdraws a pending request; earlier decided requests stay. False when none is pending. */
export async function cancelRequest(userId: number, courseId: string): Promise<boolean> {
  const result = (await query(
    `DELETE FROM enrolment_requests WHERE user_id = ? AND course_id = ? AND status = 'pending'`,
    [userId, courseId]
  )) as unknown as { affectedRows: number };
  return result.affectedRows > 0;
}

export async function submitCompletion(
  userId: number,
  courseId: string,
  proof: NewCompletionProof,
  file: Buffer | null
): Promise<void> {
  await transaction(async (tx) => {
    const [records] = (await tx.execute(
      'SELECT progress FROM course_records WHERE user_id = ? AND course_id = ? FOR UPDATE',
      [userId, courseId]
    )) as unknown as [{ progress: number }[]];
    if (!records[0]) throw new LearnerRuleError('Start the course before marking it finished.');
    if (records[0].progress >= 100) throw new LearnerRuleError('This course is already finished.');
    const [pending] = (await tx.execute(
      `SELECT id FROM course_completions
        WHERE user_id = ? AND course_id = ? AND status = 'pending' LIMIT 1`,
      [userId, courseId]
    )) as unknown as [{ id: number }[]];
    if (pending[0]) throw new LearnerRuleError('This course is already waiting for verification.');
    const [inserted] = (await tx.execute(
      `INSERT INTO course_completions
         (user_id, course_id, proof_kind, proof_url, proof_name, proof_type)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        userId,
        courseId,
        proof.kind,
        proof.kind === 'link' ? proof.url : null,
        proof.kind === 'file' ? proof.name : null,
        proof.kind === 'file' ? proof.type : null,
      ]
    )) as unknown as [{ insertId: number }];
    if (file) {
      await tx.execute('INSERT INTO certificate_files (completion_id, data) VALUES (?, ?)', [
        inserted.insertId,
        file,
      ]);
    }
  });
}

/** An uploaded certificate; `userId` limits it to that learner's own. */
export async function certificate(
  completionId: number,
  userId?: number
): Promise<{ name: string; type: string; data: Buffer } | null> {
  const rows = await query<{ proof_name: string; proof_type: string; data: Buffer }>(
    `SELECT c.proof_name, c.proof_type, f.data
       FROM course_completions c
       JOIN certificate_files f ON f.completion_id = c.id
      WHERE c.id = ? ${userId === undefined ? '' : 'AND c.user_id = ?'}`,
    userId === undefined ? [completionId] : [completionId, userId]
  );
  const row = rows[0];
  return row ? { name: row.proof_name, type: row.proof_type, data: row.data } : null;
}

// ---- admin review -------------------------------------------------------------------------

function toRequestReview(r: RequestRow, history: PastDecision[]): RequestReview {
  return {
    ...toRequest(r, history),
    learner: { id: Number(r.user_id), name: r.learner_name },
    courseTitle: r.course_title,
  };
}

function toCompletionReview(c: CompletionRow, history: PastDecision[]): CompletionReview {
  return {
    ...toClaim(c, history),
    learner: { id: Number(c.user_id), name: c.learner_name },
    courseId: c.course_id,
    courseTitle: c.course_title ?? c.course_id,
    xp: Number(c.course_xp ?? 0),
  };
}

/** How many recent decisions the review pages list. */
const RECENT = 50;

export async function reviewQueue(): Promise<ReviewQueue> {
  const [requests, completions] = await Promise.all([
    query<RequestRow>(`${REQUEST_SELECT} ORDER BY r.id`),
    query<CompletionRow>(`${COMPLETION_SELECT} ORDER BY c.id`),
  ]);
  const reqs = latestWithHistory(requests, pastRequest).map(({ current, history }) =>
    toRequestReview(current, history)
  );
  const comps = latestWithHistory(completions, pastCompletion).map(({ current, history }) =>
    toCompletionReview(current, history)
  );
  const newestDecision = <
    T extends { decision?: AdminDecision | null; review?: AdminDecision | null },
  >(
    a: T,
    b: T
  ) => (b.decision ?? b.review)!.at.localeCompare((a.decision ?? a.review)!.at);
  return {
    requests: reqs.filter((r) => r.status === 'pending'),
    completions: comps.filter((c) => c.status === 'pending'),
    decidedRequests: reqs
      .filter((r) => r.decision)
      .sort(newestDecision)
      .slice(0, RECENT),
    reviewedCompletions: comps
      .filter((c) => c.review)
      .sort(newestDecision)
      .slice(0, RECENT),
  };
}

/** How a decision went: made, nothing pending with that id, or the admin's own item. */
export type DecisionResult = 'decided' | 'missing' | 'own';

/**
 * Approves or denies a pending request. Approving starts the course for the learner. Admins
 * can't decide their own requests.
 */
export async function decideRequest(
  requestId: number,
  adminId: number,
  outcome: 'approved' | 'denied',
  note: string
): Promise<DecisionResult> {
  return transaction(async (tx) => {
    const [rows] = (await tx.execute(
      `SELECT user_id, course_id, course_title, course_xp FROM enrolment_requests
        WHERE id = ? AND status = 'pending' FOR UPDATE`,
      [requestId]
    )) as unknown as [
      { user_id: number; course_id: string; course_title: string; course_xp: number }[],
    ];
    const request = rows[0];
    if (!request) return 'missing';
    if (Number(request.user_id) === adminId) return 'own';
    await tx.execute(
      `UPDATE enrolment_requests
          SET status = ?, decided_by = ?, decided_at = NOW(3), decision_note = ?
        WHERE id = ?`,
      [outcome, adminId, note, requestId]
    );
    if (outcome === 'approved') {
      await tx.execute(
        'INSERT IGNORE INTO course_records (user_id, course_id, title, xp) VALUES (?, ?, ?, ?)',
        [request.user_id, request.course_id, request.course_title, request.course_xp]
      );
    }
    return 'decided';
  });
}

/**
 * Verifies or rejects a pending completion. Verifying finishes the course and awards its XP,
 * once. Admins can't review their own completions.
 */
export async function decideCompletion(
  completionId: number,
  adminId: number,
  outcome: 'verified' | 'rejected',
  note: string
): Promise<DecisionResult> {
  return transaction(async (tx) => {
    const [rows] = (await tx.execute(
      `SELECT user_id, course_id FROM course_completions
        WHERE id = ? AND status = 'pending' FOR UPDATE`,
      [completionId]
    )) as unknown as [{ user_id: number; course_id: string }[]];
    const claim = rows[0];
    if (!claim) return 'missing';
    if (Number(claim.user_id) === adminId) return 'own';
    await tx.execute(
      `UPDATE course_completions
          SET status = ?, reviewed_by = ?, reviewed_at = NOW(3), review_note = ?
        WHERE id = ?`,
      [outcome, adminId, note, completionId]
    );
    if (outcome === 'verified') {
      const [records] = (await tx.execute(
        `SELECT xp FROM course_records
          WHERE user_id = ? AND course_id = ? AND progress < 100 FOR UPDATE`,
        [claim.user_id, claim.course_id]
      )) as unknown as [{ xp: number }[]];
      if (records[0]) {
        await tx.execute(
          `UPDATE course_records SET progress = 100, finished_on = UTC_DATE()
            WHERE user_id = ? AND course_id = ?`,
          [claim.user_id, claim.course_id]
        );
        // The admin holds this learner's completion lock, so nothing else races this insert.
        await ensureProfile(claim.user_id, tx);
        await tx.execute('UPDATE learner_profiles SET bonus_xp = bonus_xp + ? WHERE user_id = ?', [
          records[0].xp,
          claim.user_id,
        ]);
      }
    }
    return 'decided';
  });
}
