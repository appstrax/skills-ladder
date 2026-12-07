# Collapsible rungs and the Kong rung celebration: design

## Why

On a long path the tree becomes a long scroll of courses the learner has already finished. Folding
finished rungs away keeps the tree focused on what's left. Finishing a whole rung is a bigger
moment than finishing one course, so it gets its own arcade scene, and that scene ends by folding
the rung. Separately, "See it on the path" from a course page should land on that course in the
tree, not at the top.

## Goals

- Each rung can be folded and unfolded by clicking its header box. A folded rung hides its
  course rows. The rung box and any career stages after it stay visible.
- Rungs that were already finished start folded. Each viewer's open and folded choices are
  remembered per path in localStorage, as a per-viewer convenience.
- When a learner finishes a rung while watching the tree, the Kong scene plays and then the rung
  folds.
- Admins can trigger the scene from the preview bar without changing progress.
- `?course=<id>` unfolds that course's rung and scrolls the course card into view (centred).

## Non-goals

- No server-side storage of fold state.
- Nothing changes in edit mode beyond what's listed below.

## Anti-goals

- No copied Nintendo sprite. The gorilla is our own pixel art in a Kong style, like the existing
  Pac-Man scene.
- The scene must not block anything: clicks keep working while it plays.

## The scene (about 1s plus 0.6s per course)

1. The last course's own scene plays and the card turns gold, as now.
2. A pixel-art gorilla drops onto the top of the rung box.
3. He throws one barrel per finished course in that rung, in order, staggered. Each barrel
   travels from the gorilla to its card (a roll down the trunk, then along the branch) and
   bursts on impact with a small shake of the card.
4. The gorilla leaves, then the rung's courses fold with a height transition.

With reduced motion turned on, the rung just folds.

## Approaches

- **A. CSS keyframes in the style of `completion-celebration.scss`, with each barrel's target
  passed in from code as CSS custom properties (chosen).** The code measures each card's offset
  from the rung box. This matches how the existing scenes are built.
- B. Barrels animated from code with the Web Animations API, like the drag glide. It gives more
  control over the barrel paths, but the scene's logic ends up split between styles and code.
- C. A canvas overlay. Ruled out: heavy for this, and it wouldn't match the other scenes.

## Shape of the build

- `PathTreeView` holds a `folded` set of rung indexes. It is seeded from localStorage, or, when
  nothing is stored for the path, from the rungs whose state is `done`. In edit mode every rung
  is shown open, whatever is stored, so cross-rung drags work. The fold toggle is hidden there.
- A new `RungCelebration` component renders the gorilla and the barrels over a rung. It takes
  the barrel targets as `{dx, dy}[]`.
- Replay: a missed scene plays on the next visit. When a course is marked celebrated and that
  finishes its rung, the session adds the rung to a persisted `pendingRungCelebrations` list,
  next to `pendingCelebrations`. The list is keyed `<pathId>:<rungIndex>`. A rung in that list
  stays open until its scene has played, even if fold state stored earlier says folded.
- Trigger: a pending rung plays its Kong scene once its rung box is on screen and none of its
  course scenes are still pending or playing. When the scene ends, the rung is removed from the
  pending list, folded, and the fold state is saved.
- Preview: a "Rung finished" chip in the admin preview bar. It plays on the `here` rung, or the
  first rung if there isn't one, and throws at every course in it. Then it folds the rung (the
  learner can unfold it). Progress is untouched.
- Scroll: when `?course=` is set, `PathTree` asks the view to reveal that course. The view
  unfolds the rung if needed, then calls `scrollIntoView` after the next render, as `preview()`
  does today.
- The rung box becomes a button (with `aria-expanded`) when not editing. It shows a chevron and
  a "n courses" caption when folded.

## Left to the builder

- Exact sprite pixels, barrel arc easing, and timing constants (kept next to `CELEBRATION_MS`).
- The localStorage key name and the shape of what's stored.
