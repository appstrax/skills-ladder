# SLHD-62: Save My Path and career data in the database, not the browser

Ticket: https://cadence.codecapsules.io/projects/a6dfa8de-15c9-4afc-a9d7-0fcde44b0708/board/ticket/a7f7f4d0-8c6e-4395-bb2c-eabe9baa2777
Branch: `feature/SLHD-62-career-data-in-db`, from `origin/dev`.

## Starting point

SLHD-58's database work is already on `dev` (rebased in under other hashes): catalogue, ladders,
learner progress, requests, completions and onboarding are API-backed. What is still per browser:

- `pendingCelebrations` / `pendingRungCelebrations` and `syncedAt` in `session.store.ts`
  (`localStorage`, key `skills-ladder.session`).
- Folded rungs, `rung-fold.util.ts` (`skills-ladder.folded.<pathId>`).
- Decision notices, worked out in the browser by `learner-news.util.ts` from `syncedAt`, held in
  `session.notifications` (seeded from the empty `MOCK_NOTIFICATIONS`), read state per browser.

## Design

- **Migration 0017:** `learner_celebrations (user_id, kind 'course'|'rung', item_key)` and
  `learner_folded_rungs (user_id, path_id, rungs JSON)`.
- **Scenes:** the API queues a course scene when it verifies a completion or onboarding course
  (same transaction as the XP). The browser reports a scene played with
  `POST /api/me/learner/celebrations/played {kind, key, queueRung?}`; finishing a course's scene
  can queue its rung's scene (the browser knows the learner's tree). Deleting the row means the
  scene never plays again, on any device. Snapshot: `celebrations: {courses, rungs}`.
- **Folds:** `PUT /api/me/learner/folds/:pathId {rungs}`; snapshot `foldedRungs` (only paths the
  learner has folded; others still default to finished rungs folded).
- **Notifications:** the admin decision functions send a notification to the learner after the
  decision commits (the existing `notifications` table and bell API), with the texts the browser
  used to make. The browser's notices, `syncedAt`, `learner-news.util.ts` and `MOCK_NOTIFICATIONS`
  go; the bell shows only the API's notifications, read state included.
- **Races:** scenes played and folds saved but not yet answered are kept over any snapshot that
  arrives meanwhile, so a focus reload can't replay a scene or undo a fold.
- Browser storage keeps only the theme, the role toggle and the community feed (not career data).

## Tests

- API: scenes queued on verify (course and onboarding), not on reject; played removes them for
  every session; `queueRung`; validation; folds saved per path and per account; learners only
  touch their own; decision notifications for each decision with read state shared.
- Client: session store hydrates scenes and folds from the snapshot, sends played and folds,
  keeps in-flight ones over a reload; path tree reads and saves folds through the store; bell
  shows only server notifications; no `localStorage` career keys.
- Browser: two sessions as one learner (a tab and a second cookie jar via the API).
