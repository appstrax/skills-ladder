import { Router, type Response } from 'express';

import { MAX_ONBOARDING_STEPS } from '@shared/catalogue';
import { MAX_CERTIFICATE_BYTES } from '@shared/learner-api';

import { findPath } from '../catalogue';
import {
  checkChoosePath,
  checkFoldedRungs,
  checkOnboardingProof,
  checkProfile,
  checkProof,
  checkRequest,
  checkScenePlayed,
  isId,
  isPathId,
  type Checked,
} from '../learner-rules';
import {
  activeOnboardingCourse,
  cancelRequest,
  certificate,
  choosePath,
  LearnerRuleError,
  onboardingScreenshot,
  requestEnrolment,
  requestSignoff,
  saveFoldedRungs,
  scenePlayed,
  snapshot,
  startCourse,
  submitCompletion,
  submitOnboarding,
  updateProfile,
} from '../learners';
import { requireCsrf } from '../security/csrf';
import { currentUser, requireUser } from '../security/require-user';

/** Room for a 1 MB certificate as base64 plus the rest of the request. */
export const COMPLETION_BODY_LIMIT = Math.ceil((MAX_CERTIFICATE_BYTES * 4) / 3) + 16 * 1024;
/** Room for a 1 MB screenshot on every step of an onboarding course. */
export const ONBOARDING_BODY_LIMIT =
  MAX_ONBOARDING_STEPS * Math.ceil((MAX_CERTIFICATE_BYTES * 4) / 3) + 16 * 1024;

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
    // Skipping onboarding is a testing shortcut for admins; learners unlock by sending proof.
    if (change.value.skipCompanyOnboarding && currentUser(res).role !== 'admin') {
      res.status(403).json({ errors: { form: 'Only admins can do that.' } });
      return;
    }
    await updateProfile(currentUser(res).id, change.value);
    await sendSnapshot(res);
  });

  router.post('/celebrations/played', requireCsrf, async (req, res) => {
    const played = checkScenePlayed(req.body);
    if (!passed(res, played)) return;
    await scenePlayed(currentUser(res).id, played.value);
    await sendSnapshot(res);
  });

  router.put('/folds/:pathId', requireCsrf, async (req, res) => {
    const pathId = req.params['pathId'];
    const folds = checkFoldedRungs(req.body);
    if (!isPathId(pathId)) return void res.status(400).json({ errors: { form: 'Invalid path.' } });
    if (!passed(res, folds)) return;
    if (!(await findPath(pathId))) {
      return void res.status(404).json({ errors: { form: 'That path is gone.' } });
    }
    await saveFoldedRungs(currentUser(res).id, pathId, folds.value.rungs);
    await sendSnapshot(res);
  });

  router.post('/path', requireCsrf, async (req, res) => {
    const input = checkChoosePath(req.body);
    if (!passed(res, input)) return;
    try {
      await choosePath(currentUser(res).id, input.value);
    } catch (error) {
      return conflict(res, error);
    }
    await sendSnapshot(res);
  });

  router.post('/courses/:courseId/start', requireCsrf, async (req, res) => {
    const courseId = req.params['courseId'];
    if (!isId(courseId)) return void res.status(404).json({ errors: { form: 'Not found.' } });
    try {
      await startCourse(currentUser(res).id, courseId);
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

  router.post('/stages/:stageId/signoff', requireCsrf, async (req, res) => {
    const stageId = req.params['stageId'];
    try {
      if (!isId(stageId) || !(await requestSignoff(currentUser(res).id, stageId))) {
        return void res.status(404).json({ errors: { form: 'That career stage is gone.' } });
      }
    } catch (error) {
      return conflict(res, error);
    }
    await sendSnapshot(res, 201);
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

  // Its larger body parser is mounted in app.ts, ahead of the app-wide one.
  router.post('/onboarding/:courseId', requireCsrf, async (req, res) => {
    const course = isId(req.params['courseId'])
      ? await activeOnboardingCourse(req.params['courseId'])
      : null;
    if (!course) {
      return void res.status(404).json({ errors: { form: 'That onboarding course is gone.' } });
    }
    const proofs = checkOnboardingProof(req.body, course.steps);
    if (!passed(res, proofs)) return;
    try {
      await submitOnboarding(currentUser(res).id, course.id, course.steps, proofs.value);
    } catch (error) {
      return conflict(res, error);
    }
    await sendSnapshot(res, 201);
  });

  router.get('/onboarding/:submissionId/steps/:stepId/screenshot', async (req, res) => {
    const file = await onboardingScreenshot(
      Number(req.params['submissionId']) || 0,
      String(req.params['stepId']),
      currentUser(res).id
    );
    if (!file) return void res.status(404).json({ errors: { form: 'Not found.' } });
    sendCertificate(res, file);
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
