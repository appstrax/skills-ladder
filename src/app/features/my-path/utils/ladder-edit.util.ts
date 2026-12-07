import { CareerPath, Milestone, PathCourse } from '../../../core/models';

// Ladder edits for admins. Each returns a new path and leaves the input untouched.
// Courses come from the catalogue and are addressed by id; a course sits on a path at most
// once, and learners' progress follows it wherever it moves. Milestones belong to a rung
// position ("after rung 2"), so they stay put when rungs move.

function edit(path: CareerPath, change: (draft: CareerPath) => void): CareerPath {
  const draft = structuredClone(path);
  change(draft);
  return draft;
}

function move<T>(list: T[], from: number, to: number): void {
  if (to < 0 || to >= list.length) return;
  const [item] = list.splice(from, 1);
  list.splice(to, 0, item);
}

function newId(path: CareerPath, kind: string): string {
  // Not crypto.randomUUID: that only exists on HTTPS or localhost.
  const suffix = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  return `${path.id}.${kind}-${suffix}`;
}

/** Where a course sits: its rung and its index on that rung. */
export function findCourse(path: CareerPath, id: string) {
  for (const [ri, rung] of path.rungs.entries()) {
    const ci = rung.courses.findIndex((c) => c.id === id);
    if (ci >= 0) return { ri, ci, course: rung.courses[ci] };
  }
  return null;
}

export function moveRung(path: CareerPath, ri: number, by: number): CareerPath {
  return edit(path, (p) => {
    // Colleagues on a rung move with it.
    while (p.people.length < p.rungs.length) p.people.push([]);
    move(p.rungs, ri, ri + by);
    move(p.people, ri, ri + by);
  });
}

/** Adds a rung at the top of the ladder. */
export function addRung(path: CareerPath, name: string, tagline: string): CareerPath {
  return edit(path, (p) => {
    p.rungs.push({ name: name.trim(), tagline: tagline.trim(), courses: [] });
    // Colleagues on each rung: one list per rung.
    while (p.people.length < p.rungs.length) p.people.push([]);
  });
}

export function updateRung(
  path: CareerPath,
  ri: number,
  change: { name?: string; tagline?: string }
): CareerPath {
  return edit(path, (p) => {
    const rung = p.rungs[ri];
    if (!rung) return;
    if (change.name !== undefined) rung.name = change.name.trim();
    if (change.tagline !== undefined) rung.tagline = change.tagline.trim();
  });
}

/**
 * Why a rung can't be removed, or null when it can. Only an empty rung goes: its courses and
 * any career stage after it have to be moved or removed first, so nothing disappears by accident.
 */
export function removeRungBlocker(path: CareerPath, ri: number): string | null {
  const rung = path.rungs[ri];
  if (!rung) return 'That rung no longer exists.';
  if (path.rungs.length === 1) return 'A path needs at least one rung.';
  const n = rung.courses.length;
  if (n) return `Move or remove its ${n} ${n === 1 ? 'course' : 'courses'} first.`;
  const stage = path.milestones.find((m) => m.afterRung === ri);
  if (stage) return `Move or delete the ${stage.title} career stage after it first.`;
  return null;
}

/** Removes an empty rung. Later career stages move down with their rungs. */
export function removeRung(path: CareerPath, ri: number): CareerPath {
  if (removeRungBlocker(path, ri)) return path;
  return edit(path, (p) => {
    p.rungs.splice(ri, 1);
    p.people.splice(ri, 1);
    for (const m of p.milestones) if (m.afterRung > ri) m.afterRung -= 1;
  });
}

/** Moves a course to a position on any rung, as when it's dragged. */
export function moveCourse(path: CareerPath, id: string, toRung: number, toIndex: number) {
  return edit(path, (p) => {
    const at = findCourse(p, id);
    if (!at || !p.rungs[toRung]) return;
    p.rungs[at.ri].courses.splice(at.ci, 1);
    const target = p.rungs[toRung].courses;
    target.splice(Math.max(0, Math.min(toIndex, target.length)), 0, at.course);
  });
}

/** Adds a catalogue course to the end of a rung, unless the path already has it. */
export function addCourse(path: CareerPath, ri: number, course: PathCourse): CareerPath {
  if (!path.rungs[ri] || findCourse(path, course.id)) return path;
  return edit(path, (p) => p.rungs[ri].courses.push(course));
}

export function removeCourse(path: CareerPath, id: string): CareerPath {
  return edit(path, (p) => {
    const at = findCourse(p, id);
    if (at) p.rungs[at.ri].courses.splice(at.ci, 1);
  });
}

/** Replaces a course with another catalogue course in the same place. */
export function swapCourse(path: CareerPath, id: string, course: PathCourse): CareerPath {
  if (findCourse(path, course.id)) return path;
  return edit(path, (p) => {
    const at = findCourse(p, id);
    if (at) p.rungs[at.ri].courses[at.ci] = course;
  });
}

/** The categories the path draws on, which its course picker shows first. */
export function setCategories(path: CareerPath, categoryIds: string[]): CareerPath {
  return edit(path, (p) => {
    p.categoryIds = categoryIds;
  });
}

/** Adds a career stage, after the top rung unless another is given. */
export function addMilestone(
  path: CareerPath,
  stage: { afterRung?: number; title?: string; xp?: number } = {}
): CareerPath {
  return edit(path, (p) =>
    p.milestones.push({
      id: newId(p, 'stage'),
      title: stage.title?.trim() || 'New career stage',
      afterRung: stage.afterRung ?? p.rungs.length - 1,
      xp: stage.xp ?? 250,
    })
  );
}

export function updateMilestone(
  path: CareerPath,
  id: string,
  change: Partial<Omit<Milestone, 'id'>>
): CareerPath {
  return edit(path, (p) => {
    const m = p.milestones.find((x) => x.id === id);
    if (m) Object.assign(m, change);
  });
}

export function removeMilestone(path: CareerPath, id: string): CareerPath {
  return edit(path, (p) => {
    p.milestones = p.milestones.filter((m) => m.id !== id);
  });
}

/** Problems that block saving, in plain words. */
export function ladderErrors(path: CareerPath): string[] {
  const errors: string[] = [];
  // An empty rung is fine: admins add a rung before filling it.
  path.rungs.forEach((r, ri) => {
    if (!r.name.trim()) errors.push(`Rung ${ri + 1} needs a name.`);
  });
  path.milestones.forEach((m) => {
    if (!m.title.trim()) errors.push('A career stage has no title.');
    if (!Number.isInteger(m.xp) || m.xp < 0) {
      errors.push(`${m.title || 'A career stage'} needs a whole, positive XP reward.`);
    }
    if (m.afterRung < 0 || m.afterRung >= path.rungs.length) {
      errors.push(`${m.title || 'A career stage'} must come after one of the rungs.`);
    }
  });
  return errors;
}
