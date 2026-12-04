# SLHD-58 Admin overview — plan

Branch `feature/SLHD-58-admin-overview`, from `origin/dev`.

## Scope (agreed with Lee, 2026-12-04)

- An admin area at `/admin` with an overview page and sections for paths and courses, course requests, completions and learners.
- All four ticket sections are built on today's client-side data (browser storage). Moving progress, requests and personality results into MySQL is a follow-up. Until then, an admin reviews what is stored in the browser they use.
- The admin role becomes real: it is stored on the account and checked by the server. The top-bar toggle stays, but only for real admins, to switch between the admin and learner views.
- Deleting a career stage already works in the ladder editor, but nobody could find it (you have to click the stage card in edit mode). The paths section lists every stage with a Delete action.

## Design

### Server

- Migration `0004_add_user_role.sql`: `users.role ENUM('employee','admin') NOT NULL DEFAULT 'employee'`.
- `PublicUser` gains `role`. `/api/auth/me`, login and signup return it.
- `requireAdmin` middleware: 401 when not signed in, 403 when not an admin.
- `GET /api/admin/learners?q=` (search by name, username or email) and `GET /api/admin/learners/:id`, both behind `requireAdmin`.
- `npm run admin:grant -- <email>` sets the role, because agents and the UI do not change roles.

### Client

- `AuthUser.role` → `SessionStore.accountRole`. `canAdmin` is true when the account is an admin. `isAdmin` is `canAdmin` while the admin view is on. Saved `role: 'admin'` from the old toggle no longer makes anyone an admin.
- `adminGuard` on `/admin` re-checks the session with the API and sends non-admins to `/dashboard`. The top bar shows an "Admin" link to admins.
- **Course requests:** `EnrolmentRequest` gains `status` (`pending`/`approved`/`denied`) and `decision` (who, when, optional reason). Approving starts the course. Denying shows the reason on the course page, where the learner can ask again. Requests saved before this change load as pending. The "Approve (testing)" shortcut on the course page goes; admins get a link to the requests queue instead.
- **Completions:** "Mark as finished" now sends a completion with proof: a link, or a PDF/PNG/JPEG certificate of 1 MB or less. The record stays in progress, so path progress and XP do not count it yet. Verifying sets it to finished, awards the XP once and queues the path-tree celebration. Rejecting keeps it in progress, adds a note, and the learner can send it again. Each decision records who made it and when.
- **Learners:** the server provides a searchable list of real accounts. The profile shows account details for everyone. Personality, character, path and course progress are shown for the account signed in on this browser. Other learners show a note that their progress is not on the server yet.
- **Paths & courses:** a card per path with rung and course counts and its career stages (XP, rung, Delete with confirm). "Open ladder editor" goes to `/my-path/:id?edit=1`. "Add course" opens one panel: pick a catalogue course or create a new one with the existing course form, then choose the path, rung and points. Moving and removing courses stays in the ladder editor, which already keeps learner records.
- **Overview:** counts (pending requests, completions to verify, learners, paths, active courses), plus the next few items waiting for review with links into each section.

## Tasks

1. Server: migration, role on users/sessions, `requireAdmin`, admin learners routes, grant script, API tests.
2. Client auth: role on `AuthUser`, `accountRole`/`canAdmin` in the session store, `adminGuard` with spec, top-bar link and toggle.
3. Session store: request decisions and completion claims, plus store specs (XP only on verify, audit fields).
4. Course page: completion form, pending/rejected states, denied-request state; remove the testing shortcut.
5. Admin feature: shell with sub-nav, overview, paths & courses (stage delete, add-course panel), requests, completions, learners and profile.
6. Path tree: `?edit=1` opens the editor.
7. Verify: unit and API tests, build, prettier, browser run as admin and learner in all three themes and at mobile width; code review; fix.

## Risks

- Browser storage holds about 5 MB, so certificates are limited to 1 MB. If saving fails, the learner sees an error and the claim is not stored.
- Request decisions overlap SLHD-56 (enrolment approval). This change keeps the request model small so SLHD-56 can build on it; the split still needs agreeing.
- The role check on the client is for UX only. The server enforces it for admin endpoints. Admin writes to paths and the catalogue still live in browser storage until those move to the API.

## Review and verification (2026-12-04)

- An internal review found no SQL or authz problems. Fixed from its findings:
  - Decided certificates no longer keep their file data, so browser storage doesn't fill up.
  - Certificates open through a blob whose type is checked against PDF/PNG/JPEG, never the stored data's own type.
  - Earlier decisions are kept as history and shown in the admin lists. Withdrawing a re-sent request restores the earlier decision.
  - The overview learner count comes from a total, not from a list capped at 200.
  - `adminGuard` always asks the API. Signing out or an expired session drops admin rights in the client.
  - The completion form resets per course, and a claim goes to the course it was made on.
- Found in the browser and fixed with a test: the add-course panel placed a course on rung 1 when its points were changed, because saving the points recomputed the path list and reset the form.
- Known limits, left for follow-ups:
  - In-app notices are not persisted, but the course page always shows the outcome.
  - Approving a request for a learner whose tree is locked still starts the course.
  - Review data lives in the admin's own browser, so an admin can approve their own requests until this moves to the API.

## Learner progress moved to the API (2026-12-04, Lee's follow-up)

Lee asked for admins to see every learner's data, and for the flow to work between real people. Browser storage couldn't do either, so learner progress now lives in MySQL, using proper tables as Lee chose.

- **Migration 0005:**
  - Learner profile tables: `learner_profiles`, `learner_company_courses`, `learner_signoffs` and `learner_seeded_paths`.
  - Progress tables: `course_records`, `enrolment_requests` and `course_completions`, one row per submission, so the history is just the earlier rows.
  - `certificate_files` holds the uploaded bytes.
- **Learner API (`/api/me/learner`):** load the climb, update the profile, choose a path (with a one-time seed), start a course, request or withdraw a course, and send a completion. Certificate uploads have a larger body limit and are checked against the file's actual contents. Each learner can only reach their own data.
- **Admin API:** the review queue across all learners; approve, deny, verify and reject, each recording the deciding admin's account and the time; a learner's full climb; and certificates, served sandboxed with `nosniff`.
- **Client:**
  - `SessionStore` loads the learner's data after sign-in and sends each change to the API. On failure it puts back what the API holds.
  - Decisions made since the last sync are announced (the past week on a first visit from a browser), and newly verified courses are celebrated.
  - Admin pages read from a shared `ReviewStore`.
  - Learner profiles show strengths: character strengths and tagline, personality type, and best-suited paths next to the chosen path.
- **Also fixed:**
  - The onboarding guard now waits for the sign-in load, because Angular starts a route's guards together.
  - `/admin` no longer needs the admin's own learner onboarding.
  - Log out now ends the session.
- **Still trusted from the browser, but bounded:**
  - A course's title and XP when it's started or requested (XP at most 1000).
  - The placeholder seed, accepted once per path.
  - `addXp` for onboarding, challenges and reviews (at most 1000 a call).
  - Moving the catalogue and ladders to the API would remove these.
- **Not migrated:** progress saved in browsers before this change. Learners go through onboarding once more.

### Second review (server move), 2026-12-04

- **Fixed:**
  - A course can't be started while its request is pending or after it was denied.
  - The placeholder seed is accepted only once per learner.
  - The server counts company-course and daily-challenge XP itself.
  - Admins can't decide their own requests or completions.
  - Two requests at once no longer deadlock into a 500 (the profile row is made, then locked).
  - Sign-in and CSRF are checked before the large upload body is read.
  - PDFs are served without the sandbox.
  - Out-of-order or other-account replies are dropped in the client, and the "last seen decision" mark never moves backwards.
- **Open, needs the catalogue on the server (follow-up):**
  - The server doesn't know which courses are paid, or their real XP and title, so a learner can still start a paid course without asking. They can also set its XP (up to 1000) and its title; an admin sees both when reviewing.
  - `addXp` for team-feed reviews and comments is still trusted (1–1000 a call).
- **Open, low priority:** the review queue reads all request and completion rows on each load, and `finished_on` uses the UTC date.

### Overview removed (2026-12-04, Lee)

The overview repeated what the section tabs already show (waiting counts) and what Paths and courses manages. It's gone: `/admin` opens Course requests, and the tabs run Course requests, Completions, Paths and courses, Learners.

## Ladders and catalogue on the server, rung editing (2026-12-04, Lee)

- **Migration 0006:** tables for course categories, courses, career paths, path categories, rungs, rung courses and career stages. `npm run db:migrate` fills an empty catalogue with the defaults from `shared/seed-catalogue.ts`; the browser shows the same defaults until the API answers.
- **API:**
  - `GET /api/catalogue` for signed-in people.
  - Admins save a whole ladder with `PUT /api/admin/paths/:id`, add or edit courses, archive them, and add categories.
  - A ladder has 1 to 12 rungs, each course on it once and in the catalogue; stages follow an existing rung, and a stage id starts with its path's id.
- **The review's open trust gaps are closed:**
  - A course's title and XP come from the catalogue.
  - A paid course starts only once a request is approved.
  - Starting progress is built on the server.
  - Choosing an unknown path is refused.
- **Paths and courses:** each path lists its rungs. Opening a rung shows:
  - its name and description, editable;
  - its courses, each removable, with "Add course to <rung>";
  - the career stage after it: add, edit title and XP, or delete;
  - move earlier or later, and remove, which only works on an empty rung with no stage after it and says why otherwise.
  - "Add a rung" is at the bottom of each path. Every change saves for everyone at once.
- **Empty rungs** are allowed in saved ladders now. Learners' path trees show them, and they don't count towards progress.
