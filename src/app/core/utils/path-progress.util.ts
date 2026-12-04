import {
  CareerPath,
  CatalogueCourse,
  Course,
  CourseRecord,
  Milestone,
  PathCourse,
  ProgressState,
  Rung,
} from '../models';
import { xpFor } from './tier.util';

// Progress comes from the learner's course records, so courses can be finished in any order.
// Nothing is locked: rungs only guide the order, and milestones still need every course up to
// them plus manager sign-off.

/** Course id → the learner's record of it. */
export type CourseRecords = Readonly<Record<string, CourseRecord>>;

export const PROGRESS_LABEL: Record<ProgressState, string> = {
  done: 'Completed',
  progress: 'In progress',
  open: 'Not started',
};

export const AHEAD_LABEL = 'Ahead of your rung';

/** Unfinished work above the learner's rung: open to start, just ahead of where they are. */
export function isAhead(currentRung: number, ri: number, state: ProgressState): boolean {
  return currentRung >= 0 && ri > currentRung && state !== 'done';
}

export function courseProgress(records: CourseRecords, course: PathCourse): number {
  return records[course.id]?.progress ?? 0;
}

export function courseState(records: CourseRecords, course: PathCourse): ProgressState {
  const record = records[course.id];
  if (!record) return 'open';
  return record.progress >= 100 ? 'done' : 'progress';
}

/** Done once every course is done; in progress as soon as any is started. */
function combine(states: ProgressState[]): ProgressState {
  if (!states.length) return 'open';
  if (states.every((s) => s === 'done')) return 'done';
  return states.some((s) => s !== 'open') ? 'progress' : 'open';
}

/**
 * The path as a learner sees it. An archived course drops out, so it no longer counts towards
 * rungs or milestones, unless the learner already finished it: that stays theirs.
 */
export function forLearner(path: CareerPath, records: CourseRecords): CareerPath {
  return {
    ...path,
    rungs: path.rungs.map((r) => ({
      ...r,
      courses: r.courses.filter((c) => !c.archived || courseState(records, c) === 'done'),
    })),
  };
}

/** Every course on a path, in ladder order. */
export function pathCourses(path: CareerPath): PathCourse[] {
  return path.rungs.flatMap((r) => r.courses);
}

/** Share of the courses that are finished, 0–100. */
export function percentDone(records: CourseRecords, courses: PathCourse[]): number {
  const done = courses.filter((c) => courseState(records, c) === 'done').length;
  return courses.length ? Math.round((done / courses.length) * 100) : 0;
}

export function rungState(records: CourseRecords, rung: Rung): ProgressState {
  return combine(rung.courses.map((c) => courseState(records, c)));
}

export function rungPercent(records: CourseRecords, rung: Rung): number {
  return percentDone(records, rung.courses);
}

/** The rung the learner is working on: the first one with unfinished courses; -1 once all done. */
export function currentRungIndex(path: CareerPath, records: CourseRecords): number {
  return path.rungs.findIndex((r) => r.courses.length > 0 && rungState(records, r) !== 'done');
}

/** Recommended next course: the first one in progress, else the first not started. */
export function nextCourse(path: CareerPath, records: CourseRecords): PathCourse | null {
  const all = pathCourses(path);
  return (
    all.find((c) => courseState(records, c) === 'progress') ??
    all.find((c) => courseState(records, c) === 'open') ??
    null
  );
}

export function pathPercent(path: CareerPath, records: CourseRecords): number {
  return percentDone(records, pathCourses(path));
}

/** Milestones in ladder order. */
export function sortedMilestones(path: CareerPath): Milestone[] {
  return [...path.milestones].sort((a, b) => a.afterRung - b.afterRung);
}

/** Every course up to and including the milestone's rung is finished. */
export function milestoneReady(path: CareerPath, records: CourseRecords, m: Milestone): boolean {
  return path.rungs
    .slice(0, m.afterRung + 1)
    .flatMap((r) => r.courses)
    .every((c) => courseState(records, c) === 'done');
}

/** Done once signed off; in progress while it waits for sign-off; open until then. */
export function milestoneState(
  path: CareerPath,
  records: CourseRecords,
  signedOff: readonly string[],
  m: Milestone
): ProgressState {
  if (signedOff.includes(m.id)) return 'done';
  return milestoneReady(path, records, m) ? 'progress' : 'open';
}

/**
 * Placeholder starting progress for a newly chosen path: rungs 1–2 done, rung 3 under way.
 * Replace with real progress from the API when it exists.
 */
export function seedRecords(path: CareerPath): Record<string, CourseRecord> {
  const records: Record<string, CourseRecord> = {};
  const rung3Pct = [100, 100, 100, 100, 45, 10];
  path.rungs.slice(0, 3).forEach((r, ri) =>
    r.courses.forEach((c, ci) => {
      const progress = ri < 2 ? 100 : (rung3Pct[ci] ?? 0);
      if (!progress) return;
      records[c.id] = { title: c.title, xp: xpFor(c.weight), progress, finishedOn: null };
    })
  );
  return records;
}

/** A catalogue course with the learner's progress, and its place on a path if it has one. */
export function toCourse(
  c: CatalogueCourse,
  records: CourseRecords,
  category: string,
  place: { path: CareerPath; rungIndex: number } | null
): Course {
  return {
    id: c.id,
    pathId: place?.path.id ?? null,
    pathName: place?.path.name ?? null,
    rungIndex: place?.rungIndex ?? null,
    rungName: place ? place.path.rungs[place.rungIndex].name : null,
    categoryId: c.categoryId,
    category,
    title: c.title,
    weight: c.weight,
    xp: xpFor(c.weight),
    hours: c.hours,
    lessons: c.lessons,
    status: courseState(records, c),
    progress: courseProgress(records, c),
  };
}

/** A path's courses, in ladder order, with the learner's status and progress. */
export function coursesForPath(
  path: CareerPath,
  records: CourseRecords,
  categoryName: (id: string) => string
): Course[] {
  return path.rungs.flatMap((r, rungIndex) =>
    r.courses.map((c) => toCourse(c, records, categoryName(c.categoryId), { path, rungIndex }))
  );
}
