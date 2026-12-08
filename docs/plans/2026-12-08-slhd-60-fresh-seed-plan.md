# SLHD-60: Fresh seed, 25 courses on 4 rungs

## Requirements

From the ticket's acceptance criteria:

1. The catalogue holds exactly the 25 new courses, on a fresh database and on an existing one after `npm run db:migrate`.
2. Each of the five paths has 4 rungs, in order: Foundation, Junior, Intermediate, Senior.
3. Each path has 5 courses: 2 on Foundation, then 1 each on Junior, Intermediate and Senior.
4. No path has career stages after seeding, and an admin can add one in the ladder editor.
5. Learners' course records, enrolment requests, completions and course XP are wiped. XP from onboarding, daily challenges and the team feed is kept.
6. Choosing a path marks nothing as started or done.
7. The course pages, path tree, paths overview, admin Paths and courses, and admin learner profiles all work with the new data.
8. Unit and API tests are updated and pass.

## Design

- **Seed:** `shared/seed-catalogue.ts` is rewritten as plain data.
  - **Paths:** the same five paths (same ids, names, icons, blurbs and roles), each with 5 courses.
  - **Rungs:** `DEFAULT_RUNGS` is Foundation, Junior, Intermediate and Senior, with a tagline for each.
  - **No placeholder data:** no stages, and no placeholder colleague initials.
  - **Course ids:** `<path>.<slug>`.
  - **Categories:** a handful, shared across paths where it fits.
  - **Prices and links:** free internal or official-docs courses on Foundation, and paid provider courses above it. Links go to the provider's page or a search on that provider.
- **Migration `0015_fresh_catalogue.sql`:**
  1. Take each learner's verified course XP off `bonus_xp`. Course XP is only added there when an admin verifies a completion, so it is the sum of the learner's course records that have a verified completion. The result is clamped at 0.
  2. Delete `course_completions` (certificates cascade), `enrolment_requests`, `course_records` and `learner_signoffs`. Old stage ids could collide with ids of stages admins add later.
  3. Drop `learner_seeded_paths`.
  4. Empty the catalogue tables, children first.
  5. `migrate()` already seeds an empty catalogue afterwards, so existing and fresh databases end up identical.
- **No fake progress:**
  - Server: remove `startingProgress`, and the seeding in `choosePath`.
  - Shared: remove `seededPaths` from `LearnerSnapshot`.
  - Client: remove `seedRecords`, `seedPath` and `seededPaths`.
- **Copy:** the welcome page says "four rungs, from Foundation to Senior", and the landing page ladder shows 4 rungs.

## Tasks

1. Write the new seed data, with tests on its shape (counts, rung names, 2-1-1-1 split, no stages, unique ids, valid categories).
2. Write migration 0015, with an API test that runs it over old-style data. The test checks that XP is reduced correctly and that onboarding, daily and feed XP stay.
3. Remove the fake progress (server, shared and client), and update the tests.
4. Update the tests that assumed the old seed: `catalogue-api`, `learner-api`, `db.test` (migration list), and the client specs.
5. Update the copy (welcome, landing).
6. Verify: build, client tests, API tests, migrate the local dev database, and check in the browser (courses, tree, overview, admin pages, learner profile, choosing a path).

## Risks

- **Course XP comes off:** the migration permanently removes course XP from `bonus_xp`, as agreed.
- **Placeholder before the API answers:** the browser shows the seed while it waits for the API. That copy now matches the new seed.
- **Stale browser storage:** old course ids can still be in browser storage (pending celebrations). They are ignored because those ids aren't in the catalogue.
