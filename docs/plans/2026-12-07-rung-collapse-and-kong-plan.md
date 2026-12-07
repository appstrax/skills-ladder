# Collapsible Rungs and Kong Rung Celebration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rungs on the path tree fold and unfold. Finishing a rung plays a Kong barrel scene and then folds the rung. Admins can preview that scene. `?course=` scrolls the tree to the course.

**Architecture:** Fold state lives in `PathTreeView` and is saved per path in localStorage. Finished rungs waiting for their scene are kept in the session store next to `pendingCelebrations`, so a missed scene replays. A new `RungCelebration` component draws the scene with CSS keyframes. Each barrel's target comes from code as `--dx`/`--dy` custom properties. `CelebrationScheduler` times the scene.

**Tech Stack:** Angular 21 (signals, standalone, OnPush), @ngrx/signals store, Vitest through `ng test`, SCSS.

**Spec:** `docs/plans/2026-12-07-rung-collapse-and-kong-design.md`

## Global Constraints

- The gorilla is original pixel art in a Kong style. Never copy Nintendo's sprite.
- Scene length is `1000 + 600 × barrels` ms: 500 ms to drop in, then barrels 600 ms apart, each flying 700 ms, then a 400 ms exit.
- In edit mode every rung renders open and the fold toggle is hidden.
- With reduced motion the Kong scene is skipped and the rung folds straight away.
- The scene layer is `pointer-events: none` and `aria-hidden="true"`.
- Rung keys are `` `${pathId}:${rungIndex}` ``.
- Fold state is saved in localStorage under `skills-ladder.folded.<pathId>` as a JSON array of rung indexes. Every read and write is wrapped in try/catch.
- Run one spec with `npx ng test --watch=false --include <spec path>` and the whole suite with `npx ng test --watch=false`.

## Review Focus

- **Rungs reordered after a scene was queued:** a pending key whose rung is no longer `done` is dropped without playing. Test in Task 5.
- **localStorage throws or holds junk:** folding falls back to "done rungs start folded". Test in Task 2.
- **Exploring someone else's path (`mine: false`):** folding works, and the Kong scene never plays, because pending keys belong to the learner's own path id. Test in Task 5.
- **`?course=` for a course not on this path:** reveal does nothing and nothing throws. Test in Task 7.
- **Preview on a rung with no courses:** Kong plays with no barrels, then the rung folds. Test in Task 6.

---

### Task 1: Pending rung celebrations in the session

**Files:**
- Modify: `src/app/core/state/session.store.ts` (state ~line 111, `PersistedSession` ~132, initial state ~167, `markCelebrated` ~387, persist effect ~490)
- Test: `src/app/core/state/session.store.spec.ts`

**Interfaces:**
- Produces: `pendingRungCelebrations: Signal<string[]>` (rung keys), `markRungCelebrated(key: string): void`, and `markCelebrated(courseId)` now also queues the course's rung when that finishes it.

- [ ] **Step 1: Write failing tests** in the existing `describe('SessionStore completion celebrations')`:
  - `'queues a rung once its last course is celebrated'`: finish every unfinished course in one rung of `DEFAULT_PATH_ID` with `finishVerified`, call `markCelebrated` on each, and expect `pendingRungCelebrations()` to equal `[`${DEFAULT_PATH_ID}:${ri}`]`.
  - `'does not queue a rung that still has unfinished courses'`: finish and celebrate one course in a rung that has two or more unfinished courses, then expect `[]`.
  - `'forgets a rung once its scene has played'`: after the first case, `markRungCelebrated(key)` leaves `[]`.
- [ ] **Step 2: Run** `npx ng test --watch=false --include src/app/core/state/session.store.spec.ts`. Expected: FAIL (`pendingRungCelebrations is not a function`).
- [ ] **Step 3: Implement.** Add `pendingRungCelebrations: string[]` to `SessionState`, `PersistedSession`, the initial state (with the same `Array.isArray` guard) and the persist effect. In `markCelebrated`, look up the course's rung in the learner's path (`forLearner(paths.byId(store.pathId()), records)`). If `rungState(records, rung) === 'done'`, add the key (deduped). `markRungCelebrated` filters the key out.
- [ ] **Step 4: Run the same command.** Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Queue a rung celebration when its last course is celebrated"`

### Task 2: Fold state and scene timing utils

**Files:**
- Create: `src/app/features/my-path/utils/rung-fold.util.ts` and `rung-fold.util.spec.ts`
- Modify: `src/app/features/my-path/utils/celebration.util.ts` and `celebration.util.spec.ts`

**Interfaces:**
- Produces (rung-fold.util): `readFolded(pathId: string): number[] | null`, `writeFolded(pathId: string, folded: Iterable<number>): void`, `initialFolded(rungs: readonly Pick<TreeRung, 'index' | 'state'>[], stored: readonly number[] | null, pending: readonly number[]): Set<number>`.
- Produces (celebration.util): `RUNG_INTRO_MS = 500`, `BARREL_GAP_MS = 600`, `BARREL_FLIGHT_MS = 700`, `RUNG_OUTRO_MS = 400`, `rungSceneMs(barrels: number): number`, `barrelDelayMs(i: number): number` (`RUNG_INTRO_MS + i * BARREL_GAP_MS`), `rungKey(pathId: string, rungIndex: number): string`.

- [ ] **Step 1: Write failing tests:**
  - `initialFolded` with `stored = null` folds exactly the `done` rungs.
  - With `stored = [2]` it returns `{2}` whatever the states.
  - A pending index is never folded, e.g. `stored = [1, 2]` with `pending = [1]` gives `{2}`.
  - `readFolded` returns `null` when `localStorage.getItem` throws (stub with `vi.spyOn(Storage.prototype, 'getItem')`), and `null` when the stored value isn't an array of numbers.
  - `writeFolded` followed by `readFolded` round-trips.
  - `rungSceneMs(0) === 1000`, `rungSceneMs(3) === 2800`, `barrelDelayMs(2) === 1700`, `rungKey('p', 3) === 'p:3'`.
- [ ] **Step 2: Run** both specs with `--include`. Expected: FAIL.
- [ ] **Step 3: Implement** to the signatures above.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Add rung fold state and rung scene timing"`

### Task 3: Fold and unfold rungs in the tree

**Files:**
- Modify: `src/app/features/my-path/components/path-tree-view/path-tree-view.{ts,html,scss}`
- Test: `src/app/features/my-path/components/path-tree-view/path-tree-view.spec.ts` (new `describe('PathTreeView folding')`)

**Interfaces:**
- Consumes: Task 2's `readFolded`, `writeFolded`, `initialFolded`, `rungKey`, and Task 1's `session.pendingRungCelebrations()`.
- Produces: `isFolded(rungIndex: number): boolean` (always false while `editable()`), `toggleRung(rungIndex: number): void`, and `fold(rungIndex: number): void`. `fold` adds the rung and saves. Later tasks use it.

- [ ] **Step 1: Write failing tests** with the existing `Host`. Clear localStorage in `beforeEach`.
  - `'starts finished rungs folded'`: for each rung in `tree.tree()`, `tree.isFolded(r.index)` equals `r.state === 'done'`. The `.rung-courses` element count in the DOM equals the number of open rungs.
  - `'toggles a rung and remembers it'`: toggle an open rung, expect it folded. Render a fresh fixture and expect it still folded.
  - `'shows every rung open while editing'`: set `editable` to true on the host (add an `editable` signal to `Host`) and expect no rung folded.
  - The rung header has `aria-expanded="false"` when folded.
- [ ] **Step 2: Run** with `--include`. Expected: FAIL.
- [ ] **Step 3: Implement.** Use `folded = linkedSignal(() => initialFolded(tree(), readFolded(path().id), pendingIndexesForThisPath))`. Keep the source to the path id plus the rung states so drags don't reset it.
  - When not editing, the rung box's content is wrapped in a `<button type="button" class="rung-toggle" [attr.aria-expanded]>` with a chevron icon. When folded, the caption also reads "· n courses".
  - Folded rungs skip the `.rung-courses` block. Stages still render.
  - In the SCSS, the chevron rotates 180° when the rung is open, and the course rows fade and slide in with `@starting-style` (no transition under reduced motion).
- [ ] **Step 4: Run.** Expected: PASS. Also run the existing celebration specs in the same file.
- [ ] **Step 5: Commit** `git commit -m "Fold and unfold rungs on the path tree"`

### Task 4: The Kong scene component

**Files:**
- Modify: `src/app/features/my-path/data/celebration-sprites.data.ts` to add `KONG_IDLE`, `KONG_THROW`, `BARREL` and `BONK`. Add any new palette letters to `SPRITE_PALETTE` and the comment, and add matching `--sprite-*` tokens where the existing ones are defined.
- Create: `src/app/features/my-path/components/rung-celebration/rung-celebration.{ts,html,scss,spec.ts}`

**Interfaces:**
- Produces: `<app-rung-celebration [barrels]="readonly { dx: number; dy: number }[]">` (selector `app-rung-celebration`). The host sets `--rung-scene-ms` to `rungSceneMs(barrels.length)`. Barrel `i` gets `--dx`, `--dy` (px) and `--delay` (`barrelDelayMs(i)` ms), plus `--flight-ms`.

- [ ] **Step 1: Write a failing test:** rendering with 3 barrels gives 3 `.barrel` elements. The second has `style.getPropertyValue('--dx')` equal to the input's `${dx}px` and `--delay` equal to `1100ms`. The host has `aria-hidden="true"`.
- [ ] **Step 2: Run** with `--include`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Kong uses two frames, idle and throwing, drawn with `app-pixel-sprite` as in `completion-celebration.html`. He drops onto the top of the rung box over `RUNG_INTRO_MS`, swaps to the throw frame as each barrel leaves, and hops off upwards during the last `RUNG_OUTRO_MS`.
  - Each barrel starts hidden at Kong's hands. It rolls down to `(0, var(--dy))` (the trunk), then across to `(var(--dx), var(--dy))`, spinning as it goes, with the delay `--delay` and the duration `--flight-ms`. On arrival a `BONK` burst scales in and fades.
  - Follow the comment conventions at the top of `completion-celebration.scss`.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Add the Kong rung celebration scene"`

### Task 5: Play the rung scene, then fold, with replay

**Files:**
- Modify: `src/app/features/my-path/services/celebration-scheduler.ts` and `celebration-scheduler.spec.ts`
- Modify: `path-tree-view.{ts,html,scss}` and `path-tree-view.spec.ts`

**Interfaces:**
- Consumes: Tasks 1–4.
- Produces (scheduler): `rungPlaying: Signal<ReadonlyMap<number, readonly { dx: number; dy: number }[]>>` keyed by rung index, and `celebrateRung(rungIndex: number, barrels: readonly { dx: number; dy: number }[], done: () => void): void`. The latter is ignored while that rung is booked. It runs `done` synchronously under reduced motion, or after `rungSceneMs(barrels.length)`.
- Produces (view): `rungInView(rungIndex: number, inView: boolean): void`.

- [ ] **Step 1: Write failing tests.**
  - Scheduler, with fake timers and motion allowed: `celebrateRung(1, [a, b], done)` puts rung 1 in `rungPlaying()` right away and calls `done` once after 2200 ms. A second call while it's playing is ignored.
  - View, under reduced motion as in the existing suite:
    - `'plays a pending rung and folds it'`: seed `pendingRungCelebrations` with a done rung via Task 1's flow. Call `tree.rungInView(ri, true)`, then expect `markRungCelebrated` called with the key and `isFolded(ri)` true.
    - `'waits for the rung's course scenes'`: a course of that rung still in `celebrating` means no `markRungCelebrated` call yet.
    - `'drops a pending rung that is no longer finished'`: the key points at an unfinished rung. Expect `markRungCelebrated` called and the rung not folded.
    - `'never plays on a path the learner is only exploring'`: pending keys for another path id cause no call.
- [ ] **Step 2: Run both specs.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - In the scheduler, follow `book()`/`after()`. Rung scenes don't use the course start spacing.
  - In the view, put `(appInView)` on `.rung-box`.
  - Add an effect, guarded like the course one (`editable`/`paused`, `untracked`): for each pending key of this path whose rung is on screen and has no course in `celebrating()` or `scheduler.playing()`:
    - if the rung isn't `done`, `markRungCelebrated`;
    - otherwise measure barrels as each done course card's centre minus the rung box's bottom-centre (via `cards()` and `getBoundingClientRect`), and call `celebrateRung` with `done = () => { session.markRungCelebrated(key); fold(ri); }`.
  - Render `<app-rung-celebration>` absolutely positioned over the rung box while `rungPlaying()` has the rung. Use `overflow: visible`.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Play the Kong scene when a rung is finished, then fold it"`

### Task 6: "Rung finished" preview chip

**Files:**
- Modify: `path-tree-view.ts`, `src/app/features/my-path/pages/path-tree/path-tree.{ts,html}`
- Test: `path-tree-view.spec.ts`

**Interfaces:**
- Produces: `PathTreeView.previewRung(): void` and `PathTree.previewRungCelebration(): void`.

- [ ] **Step 1: Write failing tests** with motion allowed, fake timers and a scheduler spy:
  - `previewRung()` plays on the `here` rung (or rung 0), unfolds it first, scrolls its box into view, and throws one barrel per course whatever their state. After the scene the rung is folded and `markRungCelebrated` was not called.
  - A rung with zero courses (build the path with one emptied rung) plays with `[]` and folds.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** `previewRung` measures after the next render (`afterNextRender`, as `dropped()` does), because unfolding changes the layout. In `path-tree.html`, add a `btn-chip` labelled `Rung finished` after the course options in the preview bar.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Add a Rung finished preview for admins"`

### Task 7: Scroll to the linked course on arrival

**Files:**
- Modify: `path-tree-view.ts` and `path-tree.ts`
- Test: `path-tree-view.spec.ts` and `src/app/features/my-path/pages/path-tree/path-tree.spec.ts`

**Interfaces:**
- Produces: `PathTreeView.reveal(courseId: string): void`. It unfolds the course's rung, then after the next render scrolls `[data-course-id]` to `block: 'center'` (`behavior` as in `preview()`). It does nothing for an unknown id.

- [ ] **Step 1: Write failing tests.**
  - View: with a folded done rung, `reveal(idInThatRung)` unfolds it and calls `scrollIntoView` on that card (`Element.prototype.scrollIntoView = vi.fn()`). `reveal('nope')` doesn't throw and scrolls nothing.
  - Page: setting `course` on load calls `reveal` once. Calling `openCourse` afterwards doesn't call it again.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** In `PathTree`, add an effect that runs once: when `treeView()` exists and `course()` is set and not `editing()`, call `reveal` and set a private `revealed` flag.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Scroll the tree to the course linked from its page"`

### Task 8: Full check in the app

- [ ] **Step 1:** Run `npx ng test --watch=false` and `npx ng build`. Expected: all tests pass, and the build has no errors or new warnings.
- [ ] **Step 2:** Start `npm run api` and `npm start`, then sign in as an admin and open a path tree:
  - Click "Rung finished" and watch Kong throw and the rung fold.
  - Unfold the rung by clicking its header.
  - Reload: fold choices are kept.
  - Open "See it on the path" from a course page: the tree is scrolled to that course.
  - Turn on reduced motion in the OS: the preview just folds.
- [ ] **Step 3:** Fix anything found, then commit.
