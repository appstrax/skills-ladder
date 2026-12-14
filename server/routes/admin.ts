import express, { Router } from 'express';

import {
  addCategory,
  addCourse,
  addOnboardingCourse,
  readCatalogue,
  saveLadder,
  setArchived,
  setOnboardingArchived,
  updateCourse,
  updateOnboardingCourse,
} from '../catalogue';
import {
  checkCategoryName,
  checkCourseInput,
  checkLadder,
  checkOnboardingInput,
} from '../catalogue-rules';
import { checkNote } from '../learner-rules';
import {
  certificate,
  decideCompletion,
  decideOnboarding,
  decideRequest,
  decideStage,
  onboardingScreenshot,
  reviewQueue,
  snapshot,
  type DecisionResult,
} from '../learners';
import { requireCsrf } from '../security/csrf';
import { requireAdmin } from '../security/require-admin';
import { currentUser } from '../security/require-user';
import { countLearners, findLearner, listLearners } from '../users';
import { sendCertificate } from './learner';

const SEARCH_MAX = 100;
/** What a rejected completion or onboarding proof needs said. */
const WHAT_IS_WRONG = 'Say what’s wrong, so the learner knows what to send instead.';

/** Admin-only endpoints. Every route here sits behind `requireAdmin`. */
export function adminRouter(): Router {
  const router = Router();
  router.use(requireAdmin);

  router.get('/learners', async (req, res) => {
    const q = typeof req.query['q'] === 'string' ? req.query['q'].slice(0, SEARCH_MAX) : '';
    const [learners, total] = await Promise.all([listLearners(q), countLearners()]);
    res.json({ learners, total });
  });

  router.get('/learners/:id', async (req, res) => {
    const id = Number(req.params['id']);
    const learner = Number.isSafeInteger(id) && id > 0 ? await findLearner(id) : null;
    if (!learner) {
      res.status(404).json({ errors: { form: 'Not found.' } });
      return;
    }
    res.json({ learner, snapshot: await snapshot(id) });
  });

  router.get('/review', async (_req, res) => {
    res.json(await reviewQueue());
  });

  /** Records a decision on a pending item; 404 when it's gone or already decided. */
  const decide =
    (
      act: (id: number, adminId: number, note: string) => Promise<DecisionResult>,
      noteRequired: string | false
    ): express.RequestHandler =>
    async (req, res) => {
      const note = checkNote(req.body, noteRequired);
      if (!note.ok) return void res.status(400).json({ errors: { form: note.error } });
      const id = Number(req.params['id']);
      const result =
        Number.isSafeInteger(id) && id > 0
          ? await act(id, currentUser(res).id, note.value)
          : 'missing';
      if (result === 'own') {
        return void res.status(403).json({
          errors: { form: 'Another admin needs to decide your own requests and courses.' },
        });
      }
      if (result === 'missing') {
        return void res.status(404).json({
          errors: { form: 'That is no longer waiting for a decision. Refresh the page.' },
        });
      }
      if (typeof result === 'object') {
        return void res.status(409).json({ errors: { form: result.refused } });
      }
      res.json(await reviewQueue());
    };

  router.post(
    '/requests/:id/approve',
    requireCsrf,
    decide((id, admin, note) => decideRequest(id, admin, 'approved', note), false)
  );
  router.post(
    '/requests/:id/deny',
    requireCsrf,
    decide((id, admin, note) => decideRequest(id, admin, 'denied', note), false)
  );
  router.post(
    '/completions/:id/verify',
    requireCsrf,
    decide((id, admin, note) => decideCompletion(id, admin, 'verified', note), false)
  );
  router.post(
    '/completions/:id/reject',
    requireCsrf,
    decide((id, admin, note) => decideCompletion(id, admin, 'rejected', note), WHAT_IS_WRONG)
  );
  router.post(
    '/onboarding/:id/verify',
    requireCsrf,
    decide((id, admin, note) => decideOnboarding(id, admin, 'verified', note), false)
  );
  router.post(
    '/onboarding/:id/reject',
    requireCsrf,
    decide((id, admin, note) => decideOnboarding(id, admin, 'rejected', note), WHAT_IS_WRONG)
  );
  router.post(
    '/stages/:id/approve',
    requireCsrf,
    decide((id, admin, note) => decideStage(id, admin, 'approved', note), false)
  );
  router.post(
    '/stages/:id/decline',
    requireCsrf,
    decide(
      (id, admin, note) => decideStage(id, admin, 'declined', note),
      'Say what’s missing, so the learner knows what to do before asking again.'
    )
  );

  router.get('/onboarding/:id/steps/:stepId/screenshot', async (req, res) => {
    const file = await onboardingScreenshot(
      Number(req.params['id']) || 0,
      String(req.params['stepId'])
    );
    if (!file) return void res.status(404).json({ errors: { form: 'Not found.' } });
    sendCertificate(res, file);
  });

  // ---- catalogue and ladders: each change answers with the whole catalogue ----

  const known = async () => {
    const catalogue = await readCatalogue();
    const courses = new Set(catalogue.courses.map((c) => c.id));
    const categories = new Set(catalogue.categories.map((c) => c.id));
    return {
      catalogue,
      course: (id: string) => courses.has(id),
      category: (id: string) => categories.has(id),
    };
  };
  const bad = (res: express.Response, error: string) =>
    void res.status(400).json({ errors: { form: error } });
  const missing = (res: express.Response) =>
    void res.status(404).json({ errors: { form: 'Not found. Refresh the page.' } });

  router.put('/paths/:id', requireCsrf, async (req, res) => {
    const k = await known();
    const existing = k.catalogue.paths.find((p) => p.id === req.params['id']);
    if (!existing) return missing(res);
    const ladder = checkLadder(req.body, existing, k);
    if (!ladder.ok) return bad(res, ladder.error);
    const saved = await saveLadder(ladder.value);
    if (saved === 'missing') return missing(res);
    if (saved === 'stale') {
      return void res.status(409).json({
        errors: {
          form: 'Someone changed this path since you opened it. Reload to see their changes.',
        },
      });
    }
    res.json(await readCatalogue());
  });

  router.post('/categories', requireCsrf, async (req, res) => {
    const name = checkCategoryName(req.body);
    if (!name.ok) return bad(res, name.error);
    const category = await addCategory(name.value);
    res.status(201).json({ category, catalogue: await readCatalogue() });
  });

  router.post('/courses', requireCsrf, async (req, res) => {
    const k = await known();
    const input = checkCourseInput(req.body, k.category);
    if (!input.ok) return bad(res, input.error);
    const course = await addCourse(input.value);
    res.status(201).json({ course, catalogue: await readCatalogue() });
  });

  router.put('/courses/:id', requireCsrf, async (req, res) => {
    const k = await known();
    const input = checkCourseInput(req.body, k.category);
    if (!input.ok) return bad(res, input.error);
    if (!(await updateCourse(String(req.params['id']), input.value))) return missing(res);
    res.json(await readCatalogue());
  });

  router.post('/courses/:id/archive', requireCsrf, async (req, res) => {
    const archived = (req.body as { archived?: unknown })?.archived;
    if (typeof archived !== 'boolean') return bad(res, 'Invalid request.');
    if (!(await setArchived(String(req.params['id']), archived))) return missing(res);
    res.json(await readCatalogue());
  });

  router.post('/onboarding-courses', requireCsrf, async (req, res) => {
    const input = checkOnboardingInput(req.body);
    if (!input.ok) return bad(res, input.error);
    const course = await addOnboardingCourse(input.value);
    res.status(201).json({ course, catalogue: await readCatalogue() });
  });

  router.put('/onboarding-courses/:id', requireCsrf, async (req, res) => {
    const input = checkOnboardingInput(req.body);
    if (!input.ok) return bad(res, input.error);
    if (!(await updateOnboardingCourse(String(req.params['id']), input.value))) {
      return missing(res);
    }
    res.json(await readCatalogue());
  });

  router.post('/onboarding-courses/:id/archive', requireCsrf, async (req, res) => {
    const archived = (req.body as { archived?: unknown })?.archived;
    if (typeof archived !== 'boolean') return bad(res, 'Invalid request.');
    if (!(await setOnboardingArchived(String(req.params['id']), archived))) return missing(res);
    res.json(await readCatalogue());
  });

  router.get('/completions/:id/certificate', async (req, res) => {
    const file = await certificate(Number(req.params['id']) || 0);
    if (!file) return void res.status(404).json({ errors: { form: 'Not found.' } });
    sendCertificate(res, file);
  });

  return router;
}
