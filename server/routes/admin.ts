import express, { Router } from 'express';

import { checkNote } from '../learner-rules';
import {
  certificate,
  decideCompletion,
  decideRequest,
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
      noteRequired: boolean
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
    decide((id, admin, note) => decideCompletion(id, admin, 'rejected', note), true)
  );

  router.get('/completions/:id/certificate', async (req, res) => {
    const file = await certificate(Number(req.params['id']) || 0);
    if (!file) return void res.status(404).json({ errors: { form: 'Not found.' } });
    sendCertificate(res, file);
  });

  return router;
}
