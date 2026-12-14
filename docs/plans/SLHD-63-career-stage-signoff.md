# SLHD-63: Career stage sign-off, requested by the learner and approved by an admin

Ticket: https://cadence.codecapsules.io/projects/a6dfa8de-15c9-4afc-a9d7-0fcde44b0708/board/ticket/e2d826cb-43d8-4062-8d0b-85bc74803f4b
Branch: `feature/SLHD-63-career-stage-signoff`, from `origin/dev` (SLHD-60 is already merged there,
so today nothing at all writes `learner_signoffs`).

## Requirements

- A learner who has finished every course up to a stage (`milestoneReady`, with archived courses
  dropped unless finished, as `forLearner` does) can request sign-off from the stage drawer. The
  drawer then shows **Sign-off requested**. The API refuses a stage that isn't ready, one already
  waiting and one already held.
- Admins get a **Career stages** tab next to Course requests and Completions, with a waiting count.
  Each request shows the learner (linked to their profile), path, stage, request date and the
  courses it rests on.
- Approve signs the stage off and adds its XP once. Decline needs a note. Each decision records
  who and when. Admins can't decide their own requests, like the other queues.
- The learner is notified either way. Approved: the stage is reached on the tree, the overview and
  the profile, and "You are a …" updates. Declined: the drawer shows the note and offers the
  request again.
- Only admins see the queue or call its API.
- Ladder order: a later stage can't be approved while an earlier stage on the same path isn't
  signed off. It can't be requested either while an earlier stage is neither held nor waiting
  (added after internal review: otherwise the admin would see "sign off X first" with no X in the
  queue). The drawer then says "Ask for X first".
- A waiting request whose courses are no longer all finished (or whose stage was removed) stays in
  the queue marked not ready.

## Design

- **Database (0021):** `stage_signoff_requests` (id, user, path, stage id, stage title copied at
  request time, requested_at, status `pending|approved|declined`, decided_by/at, decision_note).
  One row per request so declines stay as history; the latest row per learner and stage is
  current, like enrolment requests. `learner_signoffs` stays the record of stages held; its
  primary key makes approval's insert happen once, and XP is only added when that insert added a
  row.
- **Readiness on the server:** a pure `stageStatus(ladder, archived, finished, signedOff, stage)` in
  `server/stage-rules.ts` answers whether the courses are finished and which earlier stage is
  still unsigned. It is used when requesting (refuse not ready), when approving (refuse not ready
  or out of order) and when building the queue (mark not ready / waiting on an earlier stage).
- **Shared types:** `StageRequest` (learner view: id, pathId, stageId, requestedAt, status,
  decision, history) on `LearnerSnapshot.stageRequests`; `StageReview` (adds learner, pathName,
  stageTitle, xp, ready, waitingOn, courses) on `ReviewQueue.stages` / `decidedStages`.
- **API:** learner `POST /api/me/learner/stages/:stageId/signoff` (201 + snapshot, 409 with a
  message on a rule break); admin `POST /api/admin/stages/:id/approve` and `…/decline` (note
  required) through the existing `decide` helper, with a 409 for not ready / out of order.
  Notification kind `stage_decision` linking to `/my-path/<path>?stage=<id>`.
- **Client:** `SessionStore.stageRequests` and `requestSignoff(stageId)`; `TreeContext` carries the
  requests and `stageDetail` picks Request sign-off / Sign-off requested / declined note. The
  drawer handles the stage actions like the pending enrolment one. New `AdminStages` page at
  `/admin/stages` following `AdminRequests`; `ReviewAction` gains `stages`. The paths overview card
  names the stage held on that path.

## Tasks

1. Migration 0021, test table list in `db.test.ts`.
2. Shared types; `stage-rules.ts` with unit tests.
3. Server: `requestSignoff`, snapshot field, queue, `decideStage`; routes. API tests first.
4. Client: API service + store method; path-tree util + drawer + page; specs.
5. Admin: API service, review store EMPTY, shell tab, route, `AdminStages` page; spec.
6. Overview stage line.
7. Prettier, `npm run test:api`, `npx ng test --watch=false`, `npx ng build`, browser run-through.

## Testing

- API: request ready/not ready/duplicate/held; admin approve awards XP once (second approve is
  404, re-request after held is refused); decline needs a note, re-request allowed, history kept;
  ladder order refused; not-ready flag after a course is added to the rung; own request refused;
  non-admin 403 on queue and decisions; notifications for both outcomes.
- Unit: `stageStatus`; `stageDetail` actions per request state; admin page actions.
- Browser: the ticket's five testing steps with two accounts (admin + learner).

## Risks

- Stage ids come from admins' ladders; a stage removed while waiting must not crash the queue
  (shown as not ready, approve refused, decline allowed).
- XP uses the stage's current XP at approval time, read from the catalogue.
