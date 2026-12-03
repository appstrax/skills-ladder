import {
  CareerPath,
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

const COURSE_HOURS = ['1h 30m', '2h', '3h', '3h 30m', '4h', '5h', '6h', '7h', '9h', '14h'];
const COURSE_LESSONS = [6, 7, 9, 10, 12, 13, 14, 15, 17, 22];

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

/** Flattens a path into catalogue courses with the learner's status and progress. */
export function coursesForPath(path: CareerPath, records: CourseRecords): Course[] {
  return path.rungs.flatMap((r, ri) =>
    r.courses.map((c) => ({
      id: c.id,
      pathId: path.id,
      pathName: path.name,
      rungIndex: ri,
      rungName: r.name,
      title: c.title,
      weight: c.weight,
      xp: xpFor(c.weight),
      hours: COURSE_HOURS[c.weight - 1],
      lessons: COURSE_LESSONS[c.weight - 1],
      status: courseState(records, c),
      progress: courseProgress(records, c),
    }))
  );
}
