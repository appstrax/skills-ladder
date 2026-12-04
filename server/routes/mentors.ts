import { Router, type NextFunction, type Request, type Response } from 'express';

import {
  cleanText,
  isMentorKind,
  isValidArea,
  MENTOR_MESSAGES,
  NOTE_MAX,
  QUESTION_MAX,
  QUESTION_MIN,
  SUBJECT_MAX,
  validateMentorProfile,
} from '@shared/mentor-rules';

import * as mentors from '../mentors';
import { MentorError } from '../mentors';
import { requireCsrf } from '../security/csrf';
import { currentUser, requireUser } from '../security/require-user';

type Handler = (req: Request, res: Response) => Promise<void>;

/** Runs an async handler and turns a MentorError into its status and message. */
const handle =
  (fn: Handler) =>
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await fn(req, res);
    } catch (error) {
      if (error instanceof MentorError) {
        res.status(error.status).json({ errors: { [error.field]: error.message } });
        return;
      }
      next(error);
    }
  };

/** A positive integer id from a route param or body field, or null. */
function idOf(value: unknown): number | null {
  const n = typeof value === 'string' ? Number(value) : value;
  return typeof n === 'number' && Number.isSafeInteger(n) && n > 0 ? n : null;
}

const bad = (res: Response, errors: Record<string, string>) => res.status(400).json({ errors });
const body = (req: Request) => (req.body ?? {}) as Record<string, unknown>;

export function mentorsRouter(): Router {
  const router = Router();
  router.use(requireUser);

  router.get(
    '/',
    handle(async (req, res) => {
      const kind = req.query['kind'];
      res.json({ mentors: await mentors.listMentors(isMentorKind(kind) ? kind : undefined) });
    })
  );

  router.get(
    '/mine',
    handle(async (_req, res) => {
      res.json(await mentors.myMentors(currentUser(res).id));
    })
  );

  router.get(
    '/builds',
    handle(async (_req, res) => {
      res.json({ builds: await mentors.listBuilds() });
    })
  );

  router.get(
    '/inbox',
    handle(async (_req, res) => {
      res.json(await mentors.inbox(currentUser(res).id));
    })
  );

  router.post(
    '/profile',
    requireCsrf,
    handle(async (req, res) => {
      const result = validateMentorProfile(req.body);
      if (!result.ok) return void bad(res, result.errors);
      const id = await mentors.saveProfile(currentUser(res).id, result.value);
      res.status(201).json({ id });
    })
  );

  router.delete(
    '/profile/:id',
    requireCsrf,
    handle(async (req, res) => {
      const id = idOf(req.params['id']);
      if (!id) return void bad(res, { form: MENTOR_MESSAGES.notFound });
      await mentors.removeProfile(currentUser(res).id, id);
      res.status(204).end();
    })
  );

  router.post(
    '/choices',
    requireCsrf,
    handle(async (req, res) => {
      const { mentorProfileId, pathId } = body(req);
      const id = idOf(mentorProfileId);
      if (!id) return void bad(res, { form: MENTOR_MESSAGES.notFound });
      const path = typeof pathId === 'string' && isValidArea('path', pathId) ? pathId : null;
      const choiceId = await mentors.chooseMentor(currentUser(res).id, id, path);
      res.status(201).json({ id: choiceId });
    })
  );

  router.delete(
    '/choices/:id',
    requireCsrf,
    handle(async (req, res) => {
      const id = idOf(req.params['id']);
      if (!id) return void bad(res, { form: MENTOR_MESSAGES.notFound });
      await mentors.endChoice(currentUser(res).id, id);
      res.status(204).end();
    })
  );

  router.post(
    '/choices/:id/respond',
    requireCsrf,
    handle(async (req, res) => {
      const id = idOf(req.params['id']);
      const { accept } = body(req);
      if (!id || typeof accept !== 'boolean') return void bad(res, { form: 'Invalid request.' });
      await mentors.respondToChoice(currentUser(res).id, id, accept);
      res.status(204).end();
    })
  );

  router.post(
    '/questions',
    requireCsrf,
    handle(async (req, res) => {
      const raw = body(req);
      const toUserId = idOf(raw['toUserId']);
      const buildId = raw['buildId'] == null ? null : idOf(raw['buildId']);
      const text = cleanText(raw['body'], QUESTION_MIN, QUESTION_MAX);
      const subject = raw['subject'] == null ? null : cleanText(raw['subject'], 1, SUBJECT_MAX);
      const errors: Record<string, string> = {};
      if (!toUserId || (raw['buildId'] != null && !buildId))
        errors['form'] = MENTOR_MESSAGES.notFound;
      if (text === null) errors['body'] = MENTOR_MESSAGES.question;
      if (raw['subject'] != null && subject === null) errors['subject'] = MENTOR_MESSAGES.subject;
      if (Object.keys(errors).length) return void bad(res, errors);
      const id = await mentors.askQuestion(currentUser(res).id, {
        toUserId: toUserId!,
        buildId,
        subject,
        body: text!,
      });
      res.status(201).json({ id });
    })
  );

  router.post(
    '/questions/:id/answer',
    requireCsrf,
    handle(async (req, res) => {
      const id = idOf(req.params['id']);
      const answer = cleanText(body(req)['answer'], QUESTION_MIN, QUESTION_MAX);
      if (!id) return void bad(res, { form: MENTOR_MESSAGES.notFound });
      if (answer === null) return void bad(res, { answer: MENTOR_MESSAGES.answer });
      await mentors.answerQuestion(currentUser(res).id, id, answer);
      res.status(204).end();
    })
  );

  router.post(
    '/recommendations',
    requireCsrf,
    handle(async (req, res) => {
      const raw = body(req);
      const toUserId = idOf(raw['toUserId']);
      const kind = raw['kind'];
      const note = raw['note'] == null ? '' : cleanText(raw['note'], 0, NOTE_MAX);
      const errors: Record<string, string> = {};
      if (!toUserId) errors['toUserId'] = 'Choose a colleague.';
      if (!isMentorKind(kind)) errors['kind'] = MENTOR_MESSAGES.kind;
      else if (!isValidArea(kind, raw['area'])) errors['area'] = MENTOR_MESSAGES.area;
      if (note === null) errors['note'] = MENTOR_MESSAGES.note;
      if (Object.keys(errors).length) return void bad(res, errors);
      const id = await mentors.recommend(currentUser(res).id, {
        toUserId: toUserId!,
        kind: kind as 'path' | 'topic',
        area: raw['area'] as string,
        note: note!,
      });
      res.status(201).json({ id });
    })
  );

  return router;
}
