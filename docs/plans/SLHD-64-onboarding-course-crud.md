# SLHD-64: Onboarding courses as steps with proof, reviewed per course

Ticket: https://cadence.codecapsules.io/projects/a6dfa8de-15c9-4afc-a9d7-0fcde44b0708/board/ticket/e5d3fee2-c642-4676-a148-b016d677b8a3
Branch: `feature/SLHD-64-onboarding-course-crud`, stacked on SLHD-61 (PR #17).

## Decisions (with Lee, 2026-12-08)

- A course is a list of steps. Each step has a title, optional instructions, the expected result
  (what good proof shows) and a proof kind: confirm, screenshot or link.
- The learner sends proof for every step together; an admin reviews it as one, per course.
- My Path unlocks once every active course has been sent, before any review. Unlocking is for
  good: sending a course back, or adding a course, never relocks.
- XP (100 per course) is paid once, on verify.
- Delete means archive; learners keep what they earned.

## Design

- **Shared:** `OnboardingCourse.steps: OnboardingStep[]`, `OnboardingCourseInput` (new steps have no
  id; the API names them from their titles). `LearnerSnapshot.onboarding` holds the latest claim per
  course; `companyDone` is now the verified ones. `ReviewQueue.onboarding/reviewedOnboarding`.
  `ProfileChange.companyDone` is gone (no XP without proof); `skipCompanyOnboarding` unlocks
  without XP (admin-only testing shortcut, as before).
- **Database (0016):** `onboarding_courses` (steps JSON), `onboarding_submissions` (one row per send,
  so history stays), `onboarding_proofs` (step title and expected copied at send time),
  `onboarding_proof_files`, `learner_profiles.company_onboarded` (backfilled for anyone who finished
  the four). Empty `onboarding_courses` is seeded from `SEED_ONBOARDING`.
- **API:** admin `POST/PUT /api/admin/onboarding-courses[/:id]`, `POST …/:id/archive`,
  `POST /api/admin/onboarding/:id/verify|reject`, screenshot `GET`s for the learner and admins;
  learner `POST /api/me/learner/onboarding/:courseId` (larger body limit for screenshots).
- **Client:** course page redesigned around steps (inputs per proof kind; banners for waiting,
  verified, sent back). Onboarding tree: no folding, card captions "N steps · M min" with review
  tags, trunk ends in "Continue to your path" / "Choose your path" / locked. Admin: step editor in
  the course form; proof is reviewed in a Company onboarding section on the learner's profile,
  and Admin → Completions lists who is waiting with a link there. News and completion scenes fire
  on verify. Skipping onboarding is refused for anyone but an admin.

## Verification

- `npm run test:api`, `npx ng test --watch=false`, `npx ng build`, Prettier on changed files.
- Browser: admin adds a course with steps; learner sends proof (screenshot upload + link), sees
  waiting, sent back (note, link kept), resends; admin verifies; Pac-Man then Kong play; light,
  dark, retro and 390px wide.
