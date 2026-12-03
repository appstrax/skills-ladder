# SLHD-54 Course catalogue — plan

Branch `feature/SLHD-54-course-catalogue`, from `feature/SLHD-53-start-any-course-ladder-editor`; merged back into it when done.

## Design

- **One catalogue.** `CourseCatalogueService` holds every course (`CatalogueCourse`: title, category, points, provider, link, description, price, duration, lessons, certificate, archived) and the category list. Admin edits persist in browser storage until the database exists.
- **Seeded from today's data.** Every existing course keeps its id. The old module titles become categories, and their descriptions become course descriptions, so the existing grouping is reused. The placeholder provider, price and certificate move from `course-overview.util` into the seed.
- **Paths reference courses.** A stored ladder keeps `courseIds` per rung plus `categoryIds` for the path. `CareerPathsService` resolves them against the catalogue, so `Rung.courses` still hands out full course objects and the rest of the app keeps working. Saving a ladder turns it back into ids.
- **Progress is already keyed by course id**, so a course on two paths counts on both, and `finishCourse` already awards XP once.
- **Courses page** becomes the catalogue: every unarchived course, filtered by category, difficulty, path and search. Admins get "New course", and "Edit" / "Archive" on the course page, in a side panel.
- **Path editor:** "Add course" and "Swap" open a catalogue picker. It searches, shows the path's categories first, and hides archived courses and courses already on the path. A "Categories" panel sets the path's categories.

## Tasks

1. Models, seed data and `CourseCatalogueService` with storage and validation.
2. `CareerPathsService` resolves stored ladders; save turns them back into ids; old saved shape migrates.
3. Course view model: category and real details; course page placement on the learner's path first.
4. Courses page as the catalogue, plus the admin course form panel (add, edit, archive with confirm, new category).
5. Ladder panel: catalogue picker for add and swap; path categories panel.
6. Verify: typecheck, build, formatting, browser run-through of every acceptance criterion; code review; fix.

## Testing

The repo has no test runner configured (no test target in `angular.json`, no spec files). Verification is the type checker, the production build and a manual browser run-through of each acceptance criterion.

## Risks

- Browser storage is per browser, so edits aren't shared until the database exists.
- Saved ladders and records from SLHD-53 use the same course ids, so they keep working. Ladders saved in the SLHD-53 shape (`rung.courses`) are migrated to ids on load.
