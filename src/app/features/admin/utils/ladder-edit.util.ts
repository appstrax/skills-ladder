import { CareerPath, Milestone, PathCourse } from '../../../core/models';

// Ladder edits for the admin editor. Each returns a new path and leaves the input untouched.
// Courses keep their id when they move, so learners' progress follows them; a swapped-in
// course gets a new id, and the course it replaces keeps its records under the old one.
// Milestones belong to a rung position ("after rung 2"), so they stay put when rungs move.

export const MIN_WEIGHT = 1;
export const MAX_WEIGHT = 10;

export interface CourseDraft {
  title: string;
  weight: number;
}

/** Position of a course: rung, module, course. */
export interface CourseAt {
  ri: number;
  mi: number;
  ci: number;
}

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
  // Course ids start with the path id so course links can find their path. Not
  // crypto.randomUUID: that only exists on HTTPS or localhost.
  const suffix = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  return `${path.id}.${kind}-${suffix}`;
}

function course(path: CareerPath, draft: CourseDraft): PathCourse {
  return { id: newId(path, 'course'), title: draft.title.trim(), weight: draft.weight };
}

export function moveRung(path: CareerPath, ri: number, by: number): CareerPath {
  return edit(path, (p) => {
    // Colleagues on a rung move with it.
    while (p.people.length < p.rungs.length) p.people.push([]);
    move(p.rungs, ri, ri + by);
    move(p.people, ri, ri + by);
  });
}

export function moveModule(path: CareerPath, ri: number, mi: number, by: number): CareerPath {
  return edit(path, (p) => move(p.rungs[ri].modules, mi, mi + by));
}

/** Moves a module to the end of another rung. */
export function moveModuleToRung(path: CareerPath, ri: number, mi: number, to: number): CareerPath {
  if (to === ri) return path;
  return edit(path, (p) => {
    const [mod] = p.rungs[ri].modules.splice(mi, 1);
    p.rungs[to].modules.push(mod);
  });
}

export function addCourse(
  path: CareerPath,
  ri: number,
  mi: number,
  draft: CourseDraft
): CareerPath {
  return edit(path, (p) => p.rungs[ri].modules[mi].courses.push(course(p, draft)));
}

export function removeCourse(path: CareerPath, at: CourseAt): CareerPath {
  return edit(path, (p) => p.rungs[at.ri].modules[at.mi].courses.splice(at.ci, 1));
}

/** Replaces a course with a different one in the same place. */
export function swapCourse(path: CareerPath, at: CourseAt, draft: CourseDraft): CareerPath {
  return edit(path, (p) => {
    p.rungs[at.ri].modules[at.mi].courses[at.ci] = course(p, draft);
  });
}

export function setCourseWeight(path: CareerPath, at: CourseAt, weight: number): CareerPath {
  return edit(path, (p) => {
    p.rungs[at.ri].modules[at.mi].courses[at.ci].weight = weight;
  });
}

export function moveCourse(path: CareerPath, at: CourseAt, by: number): CareerPath {
  return edit(path, (p) => move(p.rungs[at.ri].modules[at.mi].courses, at.ci, at.ci + by));
}

/** Moves a course to the end of another module, on any rung. */
export function moveCourseToModule(
  path: CareerPath,
  at: CourseAt,
  to: { ri: number; mi: number }
): CareerPath {
  if (to.ri === at.ri && to.mi === at.mi) return path;
  return edit(path, (p) => {
    const [c] = p.rungs[at.ri].modules[at.mi].courses.splice(at.ci, 1);
    p.rungs[to.ri].modules[to.mi].courses.push(c);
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

export function validWeight(weight: number): boolean {
  return Number.isInteger(weight) && weight >= MIN_WEIGHT && weight <= MAX_WEIGHT;
}

/** Problems that block saving, in plain words. */
export function ladderErrors(path: CareerPath): string[] {
  const errors: string[] = [];
  path.rungs.forEach((r, ri) => {
    if (!r.modules.length) {
      errors.push(`Rung ${ri + 1} (${r.name}) has no modules. Move one back.`);
    }
    r.modules.forEach((m) => {
      if (!m.courses.length) {
        errors.push(`${m.title} (rung ${ri + 1}) has no courses. Add or move one into it.`);
      }
      m.courses.forEach((c) => {
        if (!c.title.trim()) errors.push(`A course in ${m.title} (rung ${ri + 1}) has no title.`);
        if (!validWeight(c.weight)) {
          errors.push(`${c.title || 'A course'} needs points between 1 and 10.`);
        }
      });
    });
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
