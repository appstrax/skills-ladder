import { Router } from 'express';

import { readCatalogue } from '../catalogue';
import { requireUser } from '../security/require-admin';

/** The course catalogue and ladders, for anyone signed in. Admins change them via /api/admin. */
export function catalogueRouter(): Router {
  const router = Router();
  router.get('/', requireUser, async (_req, res) => {
    res.json(await readCatalogue());
  });
  return router;
}
