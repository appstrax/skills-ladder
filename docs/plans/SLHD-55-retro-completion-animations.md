# SLHD-55: Retro completion animations on My Path

Ticket: SLHD-55. Branch `feature/SLHD-55-retro-completion-animations`, off
`feature/SLHD-53-start-any-course-ladder-editor` (merged back into it after review and testing).

## Requirements

The first time a learner sees a course they just finished on a path tree, one of three retro scenes
plays on its card (picked at random), ending on a new gold "done" card:

- **Pac-Man** chomps across the card, eating it; the gold card is left behind.
- **Lumberjack** walks in and chops the card 3 times; each hit adds gold, the last one completes it.
- **Brawl cloud** covers the card with dust, stars and sparks, then poofs to reveal the gold card.

Rules (from the ticket): plays once per course; only courses finished after this ships; cards in
view together start ~0.5s apart; ~2–3s each; reduced motion skips to gold; no layout shift or
blocked clicks; light, dark and retro themes. Admins get a preview control that plays any of the
animations on a card without touching progress.

Decided with Lee: add a real gold done-card look (gold border and tint, "Done" tag, gold XP) for
every finished card; add Vitest so the logic is unit tested.

## Technical design

- **What to celebrate.** `SessionStore` gets a persisted `pendingCelebrations: string[]`.
  `finishCourse` appends the course id; `markCelebrated(id)` removes it; `logOut` clears it.
  Seeded placeholder progress and older saved sessions never add to it, so existing completions
  are treated as already seen.
- **When to play.** The `InView` directive (IntersectionObserver, `intersectionRatio >= 0.5`) on
  each card reports when it is half on screen. `PathTreeView` hands pending, on-screen cards to a
  component-scoped `CelebrationScheduler`, except in edit mode or while `paused` (the course
  drawer covers the tree). The calls run `untracked`, because the scheduler reads and writes
  session state.
- **Scheduler.** Holds a `playing` signal (course id → `CelebrationScene`), staggers starts
  (`nextStartDelay`, 500ms), picks with `pickCelebration`, turns the card gold at 80%
  (`CELEBRATION_REVEAL_MS`) and marks the course celebrated then, and clears timers on destroy.
  With reduced motion it marks courses celebrated straight away.
- **Rendering.** `CompletionCelebration` wraps each card by content projection and draws the scene
  on an `aria-hidden`, `pointer-events: none` layer. Pac-Man is card-height; the lumberjack
  stands taller than the card; the brawl lays solid dust plus clouds over the whole card.
- **Sprites.** Pixel art as row strings (`data/celebration-sprites.data.ts`). The run-length
  conversion lives in `shared/components/pixel-sprite/pixel-art.util.ts`, used by the generic
  `PixelSprite` and by `CharacterSprite`. Sprite colours are `--sprite-*` tokens.
- **Gold look.** `cardLook` picks how a card shows: finished cards waiting for or in a scene keep
  the old look until the reveal. The gold card (`.course-card.is-done`) has a gold border, tint
  and glow, a "Done" tag, and gold XP.
- **Preview.** Admins (not editing, tree unlocked) see chips: Random, Pac-Man, Lumberjack, Brawl.
  `previewTargetId` picks the "Up next" course, else the first unfinished one; the card scrolls
  into view, plays, holds gold ~1.5s, then reverts. Progress is untouched.
- **Drag glide (added at Lee's request).** Courses alternate sides by position, so a drop moved
  cards across the trunk instantly. On release the tree notes each card's position (the dragged
  one at its placeholder); after the new layout renders, cards that moved animate from there
  (`glideOffsets`, Web Animations API, 260ms). Skipped with reduced motion.

## Tasks

1. Add Vitest: `test` target (`@angular/build:unit-test`), `vitest` and `jsdom` dev dependencies.
2. TDD `celebration.util.ts`: `pickAnimation`, `nextStartDelay`, `previewTarget`.
3. TDD store changes: `finishCourse` queues, `markCelebrated`, seeds do not queue, `logOut` clears.
4. TDD `CelebrationScheduler`: stagger, finish callback, reduced motion, cleanup.
5. Extract `toPixelRuns`; `PixelSprite` component; `CharacterSprite` uses the util.
6. `InView` directive.
7. `CompletionCelebration` component with the three scenes.
8. Gold done-card styles; wire into `PathTreeView`; admin preview chips on `PathTree`.
9. Prettier, build, tests; browser check in all three themes, mobile width, reduced motion.

## Testing

Unit: utilities, store and scheduler (fake timers, stubbed `matchMedia`). Manual: finish a course
from its course page, open My Path, scroll to it; refresh (no replay); finish two and see them
start in turn; reduced motion; admin preview of each kind with progress unchanged; three themes;
360px width (no horizontal scroll).

## Risks

- Sprites walk in from outside the card, so the layer clips to the card to avoid horizontal page
  scroll on mobile.
- `IntersectionObserver` is missing in jsdom, so directive behaviour is covered by manual checks.
