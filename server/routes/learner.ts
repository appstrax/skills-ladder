import { Router, type Response } from 'express';

import { MAX_CERTIFICATE_BYTES } from '@shared/learner-api';

import {
  checkChoosePath,
  checkCourse,
  checkProfile,
  checkProof,
  checkRequest,
  isId,
  type Checked,
} from '../learner-rules';
import {
  cancelRequest,
  certificate,
  choosePath,
  LearnerRuleError,
  requestEnrolment,
  snapshot,
  startCourse,
  submitCompletion,
  updateProfile,
} from '../learners';
import { requireCsrf } from '../security/csrf';
import { currentUser, requireUser } from '../security/require-admin';

/** Room for a 1 MB certificate as base64 plus the rest of the request. */
export const COMPLETION_BODY_LIMIT = Math.ceil((MAX_CERTIFICATE_BYTES * 4) / 3) + 16 * 1024;

/** Sends the error for a failed check and returns false, or returns true to carry on. */
function passed<T>(res: Response, checked: Checked<T>): checked is { ok: true; value: T } {
  if (!checked.ok) res.status(400).json({ errors: { form: checked.error } });
  return checked.ok;
}

/** Answers with the learner's whole climb, so the browser always shows what was stored. */
async function sendSnapshot(res: Response, status = 200): Promise<void> {
  res.status(status).json({ snapshot: await snapshot(currentUser(res).id) });
}

/** Rule breaks become 409s with their message; anything else is a real error. */
function conflict(res: Response, error: unknown): void {
  if (!(error instanceof LearnerRuleError)) throw error;
  res.status(409).json({ errors: { form: error.message } });
}

/**
 * The signed-in learner's own progress. Every route acts on the session's account only; ids in
 * the path name courses, never other people.
 */
export function learnerRouter(): Router {
  const router = Router();
  router.use(requireUser);

  router.get('/', async (_req, res) => sendSnapshot(res));

  router.patch('/profile', requireCsrf, async (req, res) => {
    const change = checkProfile(req.body);
    if (!passed(res, change)) return;
    await updateProfile(currentUser(res).id, change.value);
    await sendSnapshot(res);
  });

  router.post('/path', requireCsrf, async (req, res) => {
    const input = checkChoosePath(req.body);
    if (!passed(res, input)) return;
    await choosePath(currentUser(res).id, input.value);
    await sendSnapshot(res);
  });

  router.post('/courses/:courseId/start', requireCsrf, async (req, res) => {
    const courseId = req.params['courseId'];
    const course = checkCourse(req.body);
    if (!isId(courseId)) return void res.status(404).json({ errors: { form: 'Not found.' } });
    if (!passed(res, course)) return;
    try {
      await startCourse(currentUser(res).id, courseId, course.value);
    } catch (error) {
      return conflict(res, error);
    }
    await sendSnapshot(res);
  });

  router.post('/requests', requireCsrf, async (req, res) => {
    const input = checkRequest(req.body);
    if (!passed(res, input)) return;
    try {
      await requestEnrolment(currentUser(res).id, input.value);
    } catch (error) {
      return conflict(res, error);
    }
    await sendSnapshot(res, 201);
  });

  router.delete('/requests/:courseId', requireCsrf, async (req, res) => {
    const courseId = req.params['courseId'];
    if (!isId(courseId) || !(await cancelRequest(currentUser(res).id, courseId))) {
      return void res
        .status(404)
        .json({ errors: { form: 'No request is waiting for that course.' } });
    }
    await sendSnapshot(res);
  });

  // Its larger body parser is mounted in app.ts, ahead of the app-wide one.
  router.post('/courses/:courseId/completion', requireCsrf, async (req, res) => {
    const courseId = req.params['courseId'];
    if (!isId(courseId)) return void res.status(404).json({ errors: { form: 'Not found.' } });
    const input = checkProof(req.body);
    if (!passed(res, input)) return;
    try {
      await submitCompletion(currentUser(res).id, courseId, input.value.proof, input.value.file);
    } catch (error) {
      return conflict(res, error);
    }
    await sendSnapshot(res, 201);
  });

  router.get('/completions/:id/certificate', async (req, res) => {
    const file = await certificate(Number(req.params['id']) || 0, currentUser(res).id);
    if (!file) return void res.status(404).json({ errors: { form: 'Not found.' } });
    sendCertificate(res, file);
  });

  return router;
}

/**
 * Serves a stored certificate. Its type was checked against its first bytes on upload, and
 * nosniff plus a locked-down policy stop it running anything as the app.
 */
export function sendCertificate(
  res: Response,
  file: { name: string; type: string; data: Buffer }
): void {
  res.set({
    'Content-Type': file.type,
    'Content-Disposition': `inline; filename="${file.name.replace(/"/g, '')}"`,
    // Chrome won't show a PDF in a sandboxed page; a checked PDF runs in the viewer, not the app.
    'Content-Security-Policy':
      file.type === 'application/pdf'
        ? "default-src 'none'; object-src 'self'"
        : "sandbox; default-src 'none'; img-src 'self'",
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'private, no-store',
  });
  res.send(file.data);
}
