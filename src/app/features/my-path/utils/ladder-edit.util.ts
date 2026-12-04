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

export function addMilestone(path: CareerPath): CareerPath {
  return edit(path, (p) =>
    p.milestones.push({
      id: newId(p, 'stage'),
      title: 'New career stage',
      afterRung: p.rungs.length - 1,
      xp: 250,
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
  path.rungs.forEach((r, ri) => {
    if (!r.courses.length) {
      errors.push(`Rung ${ri + 1} (${r.name}) has no courses. Add or drag one onto it.`);
    }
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
