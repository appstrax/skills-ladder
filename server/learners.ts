import { courseXp } from '@shared/catalogue';
import { isCharacterLook, type CharacterLook } from '@shared/character-look';
import { COMPANY_COURSE_XP, FEED_XP, MAX_FEED_XP_PER_DAY } from '@shared/learner-api';
import type { OnboardingStep } from '@shared/catalogue';
import type {
  AdminDecision,
  ChoosePath,
  CompletionClaim,
  CompletionReview,
  CourseRecord,
  EnrolmentRequest,
  LearnerSnapshot,
  NewCompletionProof,
  OnboardingClaim,
  OnboardingReview,
  PastDecision,
  ProfileChange,
  RequestReview,
  ReviewQueue,
  ScenePlayed,
  StageRequest,
  StageReview,
  StepProof,
  SubmittedStep,
} from '@shared/learner-api';

import {
  activeOnboardingIds,
  findCourse,
  findOnboarding,
  findPath,
  readCatalogue,
} from './catalogue';
import { query, transaction, type Tx } from './db';
import type { CheckedStepProof } from './learner-rules';
import { tell, type NewNotification } from './notifications';
import { stageStatus } from './stage-rules';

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

/**
 * Groups rows by learner and `item` (a course or a stage) in id order: the last is current,
 * decided earlier ones are history.
 */
function latestWithHistory<R extends { user_id: number }>(
  rows: R[],
  past: (row: R) => PastDecision | null,
  item: (row: R) => string
): { current: R; history: PastDecision[] }[] {
  const groups = new Map<string, R[]>();
  for (const row of rows) {
    const key = `${row.user_id}:${item(row)}`;
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  return [...groups.values()].map((group) => ({
    current: group[group.length - 1],
    history: group.slice(0, -1).flatMap((r) => past(r) ?? []),
  }));
}

const byCourse = (row: { course_id: string }): string => row.course_id;

/** The saved look, whether the driver parsed the JSON column or left it as text; null if unusable. */
export function readLook(raw: CharacterLook | string | null | undefined): CharacterLook | null {
  if (!raw) return null;
  try {
    const look = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return isCharacterLook(look) ? look : null;
  } catch {
    return null;
  }
}

// ---- reading ------------------------------------------------------------------------------

interface ProfileRow {
  personality_code: string | null;
  personality_close_code: string | null;
  character_id: string | null;
  character_look: CharacterLook | string | null;
  path_id: string | null;
  path_chosen: number;
  onboarded: number;
  company_onboarded: number;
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

interface SubmissionRow {
  id: number;
  user_id: number;
  course_id: string;
  submitted_at: Date;
  status: OnboardingClaim['status'];
  decided_at: Date | null;
  note: string;
  admin_name: string | null;
  learner_name: string;
  course_title: string | null;
}

interface ProofRow {
  submission_id: number;
  step_id: string;
  step_title: string;
  expected: string;
  kind: StepProof['kind'];
  url: string | null;
  file_name: string | null;
  file_type: string | null;
}

const SUBMISSION_SELECT = `
  SELECT s.id, s.user_id, s.course_id, s.submitted_at, s.status, s.reviewed_at AS decided_at,
         s.review_note AS note, ${ADMIN_NAME} AS admin_name,
         TRIM(CONCAT(u.first_name, ' ', u.last_name)) AS learner_name, oc.title AS course_title
    FROM onboarding_submissions s
    JOIN users u ON u.id = s.user_id
    LEFT JOIN users a ON a.id = s.reviewed_by
    LEFT JOIN onboarding_courses oc ON oc.id = s.course_id`;

const PROOF_SELECT = `
  SELECT submission_id, step_id, step_title, expected, kind, url, file_name, file_type
    FROM onboarding_proofs`;

const pastSubmission = (s: SubmissionRow): PastDecision | null => {
  const d = decisionOf(s);
  return d && s.status !== 'pending' ? { ...d, outcome: s.status } : null;
};

function stepProofOf(p: ProofRow): StepProof {
  if (p.kind === 'link') return { kind: 'link', url: p.url ?? '' };
  if (p.kind === 'screenshot') {
    return { kind: 'screenshot', name: p.file_name ?? 'screenshot', type: p.file_type ?? '' };
  }
  return { kind: 'confirm' };
}

/** Each submission's latest with history, with the proof for its steps. */
async function onboardingClaims(
  rows: SubmissionRow[]
): Promise<{ row: SubmissionRow; claim: OnboardingClaim }[]> {
  const latest = latestWithHistory(rows, pastSubmission, byCourse);
  const ids = latest.map(({ current }) => Number(current.id));
  const proofs = ids.length
    ? await query<ProofRow>(
        `${PROOF_SELECT} WHERE submission_id IN (${ids.map(() => '?').join(', ')}) ORDER BY sort`,
        ids
      )
    : [];
  return latest.map(({ current, history }) => ({
    row: current,
    claim: {
      id: Number(current.id),
      status: current.status,
      submittedAt: iso(current.submitted_at),
      steps: proofs
        .filter((p) => Number(p.submission_id) === Number(current.id))
        .map((p): SubmittedStep => ({
          stepId: p.step_id,
          title: p.step_title,
          expected: p.expected,
          proof: stepProofOf(p),
        })),
      review: decisionOf(current),
      history,
    },
  }));
}

interface StageRequestRow {
  id: number;
  user_id: number;
  path_id: string;
  stage_id: string;
  stage_title: string;
  requested_at: Date;
  status: StageRequest['status'];
  decided_at: Date | null;
  note: string;
  admin_name: string | null;
  learner_name: string;
}

const STAGE_SELECT = `
  SELECT s.id, s.user_id, s.path_id, s.stage_id, s.stage_title, s.requested_at,
         s.status, s.decided_at, s.decision_note AS note, ${ADMIN_NAME} AS admin_name,
         TRIM(CONCAT(u.first_name, ' ', u.last_name)) AS learner_name
    FROM stage_signoff_requests s
    JOIN users u ON u.id = s.user_id
    LEFT JOIN users a ON a.id = s.decided_by`;

const pastStage = (s: StageRequestRow): PastDecision | null => {
  const d = decisionOf(s);
  return d && s.status !== 'pending' ? { ...d, outcome: s.status } : null;
};

const byStage = (s: StageRequestRow): string => s.stage_id;

function toStageRequest(current: StageRequestRow, history: PastDecision[]): StageRequest {
  return {
    id: Number(current.id),
    pathId: current.path_id,
    stageId: current.stage_id,
    requestedAt: iso(current.requested_at),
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
  const [
    profiles,
    company,
    signoffs,
    records,
    requests,
    completions,
    submissions,
    scenes,
    folds,
    stageRequests,
  ] = await Promise.all([
    query<ProfileRow>('SELECT * FROM learner_profiles WHERE user_id = ?', [userId]),
    query<{ course_id: string }>(
      'SELECT course_id FROM learner_company_courses WHERE user_id = ? ORDER BY done_at, course_id',
      [userId]
    ),
    query<{ milestone_id: string }>(
      'SELECT milestone_id FROM learner_signoffs WHERE user_id = ? ORDER BY signed_at, milestone_id',
      [userId]
    ),
    query<RecordRow>(
      'SELECT course_id, title, xp, progress, finished_on FROM course_records WHERE user_id = ?',
      [userId]
    ),
    query<RequestRow>(`${REQUEST_SELECT} WHERE r.user_id = ? ORDER BY r.id`, [userId]),
    query<CompletionRow>(`${COMPLETION_SELECT} WHERE c.user_id = ? ORDER BY c.id`, [userId]),
    query<SubmissionRow>(`${SUBMISSION_SELECT} WHERE s.user_id = ? ORDER BY s.id`, [userId]),
    query<{ kind: 'course' | 'rung'; item_key: string }>(
      'SELECT kind, item_key FROM learner_celebrations WHERE user_id = ? ORDER BY created_at, item_key',
      [userId]
    ),
    query<{ path_id: string; rungs: number[] | string }>(
      'SELECT path_id, rungs FROM learner_folded_rungs WHERE user_id = ? ORDER BY path_id',
      [userId]
    ),
    query<StageRequestRow>(`${STAGE_SELECT} WHERE s.user_id = ? ORDER BY s.id`, [userId]),
  ]);
  const p = profiles[0];
  const onboarding = Object.fromEntries(
    (await onboardingClaims(submissions)).map(({ row, claim }) => [row.course_id, claim])
  );
  const claims = new Map(
    latestWithHistory(completions, pastCompletion, byCourse).map(({ current, history }) => [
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
    characterLook: readLook(p?.character_look),
    pathId: p?.path_id ?? null,
    pathChosen: !!p?.path_chosen,
    onboarded: !!p?.onboarded,
    bonusXp: Number(p?.bonus_xp ?? 0),
    dailyDoneOn: day(p?.daily_done_on ?? null),
    companyDone: company.map((c) => c.course_id),
    onboarding,
    companyOnboarded: !!p?.company_onboarded,
    courseRecords,
    enrolmentRequests: latestWithHistory(requests, pastRequest, byCourse).map(
      ({ current, history }) => toRequest(current, history)
    ),
    signedOff: signoffs.map((s) => s.milestone_id),
    stageRequests: latestWithHistory(stageRequests, pastStage, byStage).map(
      ({ current, history }) => toStageRequest(current, history)
    ),
    celebrations: {
      courses: scenes.filter((c) => c.kind === 'course').map((c) => c.item_key),
      rungs: scenes.filter((c) => c.kind === 'rung').map((c) => c.item_key),
    },
    foldedRungs: Object.fromEntries(
      folds.map((f) => [f.path_id, typeof f.rungs === 'string' ? JSON.parse(f.rungs) : f.rungs])
    ),
  };
}

/**
 * A scene has played, so no device plays it again. A course's scene queues its rung's only when
 * it was still waiting: a second device catching up on an old copy can't queue a rung scene that
 * has already played.
 */
export async function scenePlayed(userId: number, played: ScenePlayed): Promise<void> {
  await transaction(async (tx) => {
    const [deleted] = (await tx.execute(
      'DELETE FROM learner_celebrations WHERE user_id = ? AND kind = ? AND item_key = ?',
      [userId, played.kind, played.key]
    )) as unknown as [{ affectedRows: number }];
    if (played.queueRung && deleted.affectedRows) {
      await tx.execute(
        "INSERT IGNORE INTO learner_celebrations (user_id, kind, item_key) VALUES (?, 'rung', ?)",
        [userId, played.queueRung]
      );
    }
  });
}

/** Saves the rungs folded on a path, replacing what was folded there before. */
export async function saveFoldedRungs(
  userId: number,
  pathId: string,
  rungs: readonly number[]
): Promise<void> {
  await query(
    `INSERT INTO learner_folded_rungs (user_id, path_id, rungs) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE rungs = VALUES(rungs)`,
    [userId, pathId, JSON.stringify(rungs)]
  );
}

/** Queues a verified course's path tree scene, inside the transaction that verifies it. */
async function queueCourseScene(tx: Tx, userId: number, courseId: string): Promise<void> {
  await tx.execute(
    "INSERT IGNORE INTO learner_celebrations (user_id, kind, item_key) VALUES (?, 'course', ?)",
    [userId, courseId]
  );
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
    if (change.characterLook !== undefined) {
      sets.push('character_look = ?');
      params.push(change.characterLook ? JSON.stringify(change.characterLook) : null);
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
    if (change.skipCompanyOnboarding) {
      await tx.execute('UPDATE learner_profiles SET company_onboarded = 1 WHERE user_id = ?', [
        userId,
      ]);
    }
    // XP the server can count itself: once per challenge week.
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

/** Picks a path. Progress only ever comes from the learner's own courses. */
export async function choosePath(userId: number, input: ChoosePath): Promise<void> {
  if (!(await findPath(input.pathId))) {
    throw new LearnerRuleError('That career path doesn’t exist.');
  }
  await ensureProfile(userId);
  await query('UPDATE learner_profiles SET path_id = ?, path_chosen = 1 WHERE user_id = ?', [
    input.pathId,
    userId,
  ]);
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

/**
 * Proof sent for every step of an onboarding course, for an admin to review. Once every active
 * course has proof waiting or verified, onboarding is finished for good.
 */
export async function submitOnboarding(
  userId: number,
  courseId: string,
  steps: readonly OnboardingStep[],
  proofs: readonly CheckedStepProof[]
): Promise<void> {
  await ensureProfile(userId);
  await transaction(async (tx) => {
    // The profile row is this learner's lock, so two sends at once can't both pass the checks.
    await tx.execute('SELECT user_id FROM learner_profiles WHERE user_id = ? FOR UPDATE', [userId]);
    const [verified] = (await tx.execute(
      'SELECT 1 FROM learner_company_courses WHERE user_id = ? AND course_id = ?',
      [userId, courseId]
    )) as unknown as [unknown[]];
    if (verified.length) throw new LearnerRuleError('This course is already verified.');
    const [pending] = (await tx.execute(
      `SELECT id FROM onboarding_submissions
        WHERE user_id = ? AND course_id = ? AND status = 'pending' LIMIT 1`,
      [userId, courseId]
    )) as unknown as [{ id: number }[]];
    if (pending[0]) throw new LearnerRuleError('This course is already waiting for review.');
    const [inserted] = (await tx.execute(
      'INSERT INTO onboarding_submissions (user_id, course_id) VALUES (?, ?)',
      [userId, courseId]
    )) as unknown as [{ insertId: number }];
    const id = inserted.insertId;
    for (const [sort, { stepId, proof, file }] of proofs.entries()) {
      const step = steps.find((s) => s.id === stepId)!;
      await tx.execute(
        `INSERT INTO onboarding_proofs
           (submission_id, step_id, sort, step_title, expected, kind, url, file_name, file_type)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          stepId,
          sort,
          step.title,
          step.expected,
          proof.kind,
          proof.kind === 'link' ? proof.url : null,
          proof.kind === 'screenshot' ? proof.name : null,
          proof.kind === 'screenshot' ? proof.type : null,
        ]
      );
      if (file) {
        await tx.execute(
          'INSERT INTO onboarding_proof_files (submission_id, step_id, data) VALUES (?, ?, ?)',
          [id, stepId, file]
        );
      }
    }
    const [sent] = (await tx.execute(
      `SELECT course_id FROM learner_company_courses WHERE user_id = ?
       UNION
       SELECT course_id FROM onboarding_submissions WHERE user_id = ? AND status = 'pending'`,
      [userId, userId]
    )) as unknown as [{ course_id: string }[]];
    const done = new Set(sent.map((r) => r.course_id));
    if ((await activeOnboardingIds(tx)).every((c) => done.has(c))) {
      await tx.execute('UPDATE learner_profiles SET company_onboarded = 1 WHERE user_id = ?', [
        userId,
      ]);
    }
  });
}

/** A step's screenshot; `userId` limits it to that learner's own. */
export async function onboardingScreenshot(
  submissionId: number,
  stepId: string,
  userId?: number
): Promise<{ name: string; type: string; data: Buffer } | null> {
  const rows = await query<{ file_name: string; file_type: string; data: Buffer }>(
    `SELECT p.file_name, p.file_type, f.data
       FROM onboarding_proofs p
       JOIN onboarding_submissions s ON s.id = p.submission_id
       JOIN onboarding_proof_files f
         ON f.submission_id = p.submission_id AND f.step_id = p.step_id
      WHERE p.submission_id = ? AND p.step_id = ? ${userId === undefined ? '' : 'AND s.user_id = ?'}`,
    userId === undefined ? [submissionId, stepId] : [submissionId, stepId, userId]
  );
  const row = rows[0];
  return row ? { name: row.file_name, type: row.file_type, data: row.data } : null;
}

/** The catalogue's courses by id, as `stageStatus` reads them. */
async function stageCatalogue() {
  const catalogue = await readCatalogue();
  return {
    paths: catalogue.paths,
    courses: new Map(
      catalogue.courses.map((c) => [c.id, { title: c.title, archived: c.archived }])
    ),
  };
}

/** Courses finished and stages held by each of these learners, read inside `tx` when given. */
async function stageProgressOf(userIds: readonly number[], tx?: Tx) {
  const ids = [...new Set(userIds)];
  const progress = new Map(
    ids.map((id) => [id, { finished: new Set<string>(), signedOff: [] as string[] }])
  );
  if (!ids.length) return progress;
  const marks = ids.map(() => '?').join(', ');
  const read = async <T>(sql: string): Promise<T[]> =>
    tx ? ((await tx.execute(sql, ids)) as unknown as [T[]])[0] : query<T>(sql, ids);
  const [finished, signed] = await Promise.all([
    read<{ user_id: number; course_id: string }>(
      `SELECT user_id, course_id FROM course_records
        WHERE user_id IN (${marks}) AND progress >= 100`
    ),
    read<{ user_id: number; milestone_id: string }>(
      `SELECT user_id, milestone_id FROM learner_signoffs WHERE user_id IN (${marks})
        ORDER BY signed_at, milestone_id`
    ),
  ]);
  for (const r of finished) progress.get(Number(r.user_id))!.finished.add(r.course_id);
  for (const r of signed) progress.get(Number(r.user_id))!.signedOff.push(r.milestone_id);
  return progress;
}

/**
 * Asks for a career stage to be signed off. False when no path has that stage. Refused while one
 * is waiting, once the stage is held, and until every course up to it is finished.
 */
export async function requestSignoff(userId: number, stageId: string): Promise<boolean> {
  const { paths, courses } = await stageCatalogue();
  const path = paths.find((p) => p.milestones.some((m) => m.id === stageId));
  if (!path) return false;
  await ensureProfile(userId);
  await transaction(async (tx) => {
    // The profile row is this learner's lock, so two requests at once can't both pass the checks.
    await tx.execute('SELECT user_id FROM learner_profiles WHERE user_id = ? FOR UPDATE', [userId]);
    const progress = (await stageProgressOf([userId], tx)).get(userId)!;
    if (progress.signedOff.includes(stageId)) {
      throw new LearnerRuleError('You already hold this stage.');
    }
    const [latest] = (await tx.execute(
      `SELECT status FROM stage_signoff_requests WHERE user_id = ? AND stage_id = ?
        ORDER BY id DESC LIMIT 1`,
      [userId, stageId]
    )) as unknown as [{ status: string }[]];
    if (latest[0]?.status === 'pending') {
      throw new LearnerRuleError('You already asked for this stage to be signed off.');
    }
    const status = stageStatus(path, stageId, { courses, ...progress })!;
    if (!status.ready) {
      throw new LearnerRuleError('Finish every course up to this stage first.');
    }
    // Stages are signed off in ladder order, so each earlier one must be held or waiting.
    const [pending] = (await tx.execute(
      `SELECT stage_id FROM stage_signoff_requests WHERE user_id = ? AND status = 'pending'`,
      [userId]
    )) as unknown as [{ stage_id: string }[]];
    const unasked = path.milestones
      .filter((m) => m.afterRung < status.stage.afterRung)
      .filter((m) => !progress.signedOff.includes(m.id))
      .filter((m) => !pending.some((p) => p.stage_id === m.id))
      .sort((a, b) => a.afterRung - b.afterRung)[0];
    if (unasked) throw new LearnerRuleError(`Ask for ${unasked.title} first.`);
    await tx.execute(
      `INSERT INTO stage_signoff_requests (user_id, path_id, stage_id, stage_title)
       VALUES (?, ?, ?, ?)`,
      [userId, path.id, stageId, status.stage.title]
    );
  });
  return true;
}

/** The onboarding course a learner sends proof for: active ones only. */
export async function activeOnboardingCourse(courseId: string) {
  const course = await findOnboarding(courseId);
  return course && !course.archived ? course : null;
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

/** Sign-off requests with where each learner stands with the stage, as the ladder is now. */
async function stageReviews(rows: StageRequestRow[]): Promise<StageReview[]> {
  const latest = latestWithHistory(rows, pastStage, byStage);
  const [{ paths, courses }, progress] = await Promise.all([
    stageCatalogue(),
    stageProgressOf(latest.map(({ current }) => Number(current.user_id))),
  ]);
  return latest.map(({ current, history }) => {
    const path = paths.find((p) => p.id === current.path_id);
    const status = path
      ? stageStatus(path, current.stage_id, {
          courses,
          ...progress.get(Number(current.user_id))!,
        })
      : null;
    return {
      ...toStageRequest(current, history),
      learner: { id: Number(current.user_id), name: current.learner_name },
      pathName: path?.name ?? current.path_id,
      stageTitle: status?.stage.title ?? current.stage_title,
      xp: status?.stage.xp ?? 0,
      ready: status?.ready ?? false,
      waitingOn: status?.waitingOn ?? null,
      courses: status?.courses ?? [],
    };
  });
}

export async function reviewQueue(): Promise<ReviewQueue> {
  const [requests, completions, submissions, stageRows] = await Promise.all([
    query<RequestRow>(`${REQUEST_SELECT} ORDER BY r.id`),
    query<CompletionRow>(`${COMPLETION_SELECT} ORDER BY c.id`),
    query<SubmissionRow>(`${SUBMISSION_SELECT} ORDER BY s.id`),
    query<StageRequestRow>(`${STAGE_SELECT} ORDER BY s.id`),
  ]);
  const stages = await stageReviews(stageRows);
  const onboarding = (await onboardingClaims(submissions)).map(
    ({ row, claim }): OnboardingReview => ({
      ...claim,
      learner: { id: Number(row.user_id), name: row.learner_name },
      courseId: row.course_id,
      courseTitle: row.course_title ?? row.course_id,
    })
  );
  const reqs = latestWithHistory(requests, pastRequest, byCourse).map(({ current, history }) =>
    toRequestReview(current, history)
  );
  const comps = latestWithHistory(completions, pastCompletion, byCourse).map(
    ({ current, history }) => toCompletionReview(current, history)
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
    onboarding: onboarding.filter((o) => o.status === 'pending'),
    stages: stages.filter((s) => s.status === 'pending'),
    decidedRequests: reqs
      .filter((r) => r.decision)
      .sort(newestDecision)
      .slice(0, RECENT),
    reviewedCompletions: comps
      .filter((c) => c.review)
      .sort(newestDecision)
      .slice(0, RECENT),
    reviewedOnboarding: onboarding
      .filter((o) => o.review)
      .sort(newestDecision)
      .slice(0, RECENT),
    decidedStages: stages
      .filter((s) => s.decision)
      .sort(newestDecision)
      .slice(0, RECENT),
  };
}

/**
 * How a decision went: made, nothing pending with that id, the admin's own item, or refused by a
 * rule, with a message fit to show.
 */
export type DecisionResult = 'decided' | 'missing' | 'own' | { refused: string };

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
  // Told once the decision is saved, outside its transaction (see `notify`).
  let notice = null as NewNotification | null;
  const result = await transaction(async (tx): Promise<DecisionResult> => {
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
    const title = request.course_title;
    notice = {
      userId: Number(request.user_id),
      kind: 'enrolment_decision',
      link: `/courses/${request.course_id}`,
      ...(outcome === 'approved'
        ? { title: 'Enrolment approved', detail: `You can start ${title} now` }
        : { title: 'Enrolment not approved', detail: note ? `${title}: ${note}` : title }),
    };
    return 'decided';
  });
  if (notice) await tell(notice);
  return result;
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
  let notice = null as NewNotification | null;
  const result = await transaction(async (tx): Promise<DecisionResult> => {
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
    const [records] = (await tx.execute(
      `SELECT title, xp, progress FROM course_records
        WHERE user_id = ? AND course_id = ? FOR UPDATE`,
      [claim.user_id, claim.course_id]
    )) as unknown as [{ title: string; xp: number; progress: number }[]];
    const record = records[0];
    if (outcome === 'verified') {
      if (record && Number(record.progress) < 100) {
        await tx.execute(
          `UPDATE course_records SET progress = 100, finished_on = UTC_DATE()
            WHERE user_id = ? AND course_id = ?`,
          [claim.user_id, claim.course_id]
        );
        // The admin holds this learner's completion lock, so nothing else races this insert.
        await ensureProfile(claim.user_id, tx);
        await tx.execute('UPDATE learner_profiles SET bonus_xp = bonus_xp + ? WHERE user_id = ?', [
          record.xp,
          claim.user_id,
        ]);
        await queueCourseScene(tx, claim.user_id, claim.course_id);
      }
    }
    const title = record?.title ?? claim.course_id;
    notice = {
      userId: Number(claim.user_id),
      kind: 'completion_decision',
      link: `/courses/${claim.course_id}`,
      ...(outcome === 'verified'
        ? { title: 'Course verified', detail: `${title} is finished · +${record?.xp ?? 0} XP` }
        : { title: 'Completion not verified', detail: `${title}: ${note}` }),
    };
    return 'decided';
  });
  if (notice) await tell(notice);
  return result;
}

/**
 * Verifies or sends back onboarding proof. Verifying adds the course's XP, once. Sending back
 * doesn't lock the path again; the learner fixes the proof and sends it again.
 */
export async function decideOnboarding(
  submissionId: number,
  adminId: number,
  outcome: 'verified' | 'rejected',
  note: string
): Promise<DecisionResult> {
  let decided = null as { userId: number; courseId: string } | null;
  const result = await transaction(async (tx): Promise<DecisionResult> => {
    const [rows] = (await tx.execute(
      `SELECT user_id, course_id FROM onboarding_submissions
        WHERE id = ? AND status = 'pending' FOR UPDATE`,
      [submissionId]
    )) as unknown as [{ user_id: number; course_id: string }[]];
    const claim = rows[0];
    if (!claim) return 'missing';
    if (Number(claim.user_id) === adminId) return 'own';
    await tx.execute(
      `UPDATE onboarding_submissions
          SET status = ?, reviewed_by = ?, reviewed_at = NOW(3), review_note = ?
        WHERE id = ?`,
      [outcome, adminId, note, submissionId]
    );
    if (outcome === 'verified') {
      const [added] = (await tx.execute(
        'INSERT IGNORE INTO learner_company_courses (user_id, course_id) VALUES (?, ?)',
        [claim.user_id, claim.course_id]
      )) as unknown as [{ affectedRows: number }];
      if (added.affectedRows) {
        await tx.execute('UPDATE learner_profiles SET bonus_xp = bonus_xp + ? WHERE user_id = ?', [
          COMPANY_COURSE_XP,
          claim.user_id,
        ]);
        await queueCourseScene(tx, claim.user_id, claim.course_id);
      }
    }
    decided = { userId: Number(claim.user_id), courseId: claim.course_id };
    return 'decided';
  });
  if (decided) {
    const title = (await findOnboarding(decided.courseId))?.title ?? decided.courseId;
    await tell({
      userId: decided.userId,
      kind: 'onboarding_decision',
      link: `/company-onboarding/${decided.courseId}`,
      ...(outcome === 'verified'
        ? {
            title: 'Onboarding course verified',
            detail: `${title} is done · +${COMPANY_COURSE_XP} XP`,
          }
        : { title: 'Onboarding proof sent back', detail: `${title}: ${note}` }),
    });
  }
  return result;
}

/**
 * Approves or declines a pending sign-off request. Approving signs the stage off and adds its XP,
 * once; it needs every course up to the stage finished, as the ladder is now, and every earlier
 * stage on the path signed off. Admins can't decide their own requests.
 */
export async function decideStage(
  requestId: number,
  adminId: number,
  outcome: 'approved' | 'declined',
  note: string
): Promise<DecisionResult> {
  const { paths, courses } = await stageCatalogue();
  let notice = null as NewNotification | null;
  const result = await transaction(async (tx): Promise<DecisionResult> => {
    const [rows] = (await tx.execute(
      `SELECT user_id, path_id, stage_id, stage_title FROM stage_signoff_requests
        WHERE id = ? AND status = 'pending' FOR UPDATE`,
      [requestId]
    )) as unknown as [
      { user_id: number; path_id: string; stage_id: string; stage_title: string }[],
    ];
    const request = rows[0];
    if (!request) return 'missing';
    const userId = Number(request.user_id);
    if (userId === adminId) return 'own';
    let xp = 0;
    const path = paths.find((p) => p.id === request.path_id);
    // Named as it is now, as the queue names it; the title asked for if it has been removed.
    const title =
      path?.milestones.find((m) => m.id === request.stage_id)?.title ?? request.stage_title;
    if (outcome === 'approved') {
      const progress = (await stageProgressOf([userId], tx)).get(userId)!;
      const status = path ? stageStatus(path, request.stage_id, { courses, ...progress }) : null;
      if (!status) {
        return { refused: 'That stage is no longer on the path. Decline it instead.' };
      }
      if (!status.ready) {
        return {
          refused: `The learner hasn’t finished every course up to ${status.stage.title}.`,
        };
      }
      if (status.waitingOn) return { refused: `Sign off ${status.waitingOn} first.` };
      // The stage's primary key makes this once: XP only follows a row actually added.
      const [added] = (await tx.execute(
        'INSERT IGNORE INTO learner_signoffs (user_id, milestone_id) VALUES (?, ?)',
        [userId, request.stage_id]
      )) as unknown as [{ affectedRows: number }];
      if (added.affectedRows) {
        xp = status.stage.xp;
        await ensureProfile(userId, tx);
        await tx.execute('UPDATE learner_profiles SET bonus_xp = bonus_xp + ? WHERE user_id = ?', [
          xp,
          userId,
        ]);
      }
    }
    await tx.execute(
      `UPDATE stage_signoff_requests
          SET status = ?, decided_by = ?, decided_at = NOW(3), decision_note = ?
        WHERE id = ?`,
      [outcome, adminId, note, requestId]
    );
    notice = {
      userId,
      kind: 'stage_decision',
      link: `/my-path/${request.path_id}?stage=${request.stage_id}`,
      ...(outcome === 'approved'
        ? { title: 'Career stage reached', detail: `${title} is signed off · +${xp} XP` }
        : { title: 'Career stage not signed off', detail: `${title}: ${note}` }),
    };
    return 'decided';
  });
  if (notice) await tell(notice);
  return result;
}
