import { Router, type Response } from 'express';
import rateLimit from 'express-rate-limit';

import {
  calculate,
  checkAnswers,
  fetchQuestions,
  PersonalityUnavailable,
  QUESTION_COUNT,
} from '../personality';
import { requireCsrf } from '../security/csrf';
import { currentUser, requireUser } from '../security/require-user';

const UNAVAILABLE = 'The personality test is unavailable right now. Try again, or skip it for now.';

/** Sends `run`'s result as JSON, or a 502 when OpenJung can't be used. */
async function respond(res: Response, run: () => Promise<object>): Promise<void> {
  try {
    res.json(await run());
  } catch (error) {
    if (!(error instanceof PersonalityUnavailable)) throw error;
    res.status(502).json({ errors: { form: UNAVAILABLE } });
  }
}

/** The signed-in learner's personality test, scored by OpenJung (the free OEJTS test). */
export function personalityRouter(): Router {
  const router = Router();
  router.use(requireUser);
  // Each call can reach the free OpenJung service, so keep one account to a human pace. The count
  // is per account (the app-wide per-IP limit in app.ts still applies on top).
  router.use(
    rateLimit({
      windowMs: 60 * 1000,
      limit: 20,
      standardHeaders: true,
      legacyHeaders: false,
      keyGenerator: (_req, res) => `user:${currentUser(res).id}`,
      handler: (_req, res) => {
        res.status(429).json({ errors: { form: 'Too many tries. Please wait a moment.' } });
      },
    })
  );

  router.get('/questions', (_req, res) =>
    respond(res, async () => ({ questions: await fetchQuestions() }))
  );

  router.post('/calculate', requireCsrf, async (req, res) => {
    const answers = checkAnswers(req.body);
    if (!answers) {
      res.status(400).json({ errors: { form: `Answer all ${QUESTION_COUNT} questions.` } });
      return;
    }
    await respond(res, async () => ({ personality: await calculate(answers) }));
  });

  return router;
}
