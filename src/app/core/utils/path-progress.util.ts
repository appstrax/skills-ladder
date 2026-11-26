import { CareerPath, Course, ProgressState } from '../models';
import { xpFor } from './tier.util';

// Placeholder progress model.
// On the learner's own path: rungs 1–2 done, rung 3 in progress, rung 4 open, the rest locked.
// Other paths are shown as "open" so they can be explored.
// Replace with real progress from the API when it exists.

export const PROGRESS_LABEL: Record<ProgressState, string> = {
  done: 'Completed',
  progress: 'In progress',
  open: 'Not started',
  locked: 'Locked',
};

/** Rung index after which a career stage is reached → stage index. */
export const STAGE_AFTER_RUNG: Record<number, number> = { 1: 0, 3: 1, 5: 2 };
export const STAGE_REWARD_XP = [250, 500, 1000];

const COURSE_HOURS = ['1h 30m', '2h', '3h', '3h 30m', '4h', '5h', '6h', '7h', '9h', '14h'];
const COURSE_LESSONS = [6, 7, 9, 10, 12, 13, 14, 15, 17, 22];
const IN_PROGRESS_PCT = [0, 45, 10];

export function rungState(isMine: boolean, ri: number): ProgressState {
  if (!isMine) return 'open';
  if (ri < 2) return 'done';
  if (ri === 2) return 'progress';
  if (ri === 3) return 'open';
  return 'locked';
}

export function moduleState(isMine: boolean, ri: number, mi: number): ProgressState {
  const r = rungState(isMine, ri);
  if (r !== 'progress') return r;
  return mi === 0 ? 'done' : 'progress';
}

export function courseState(isMine: boolean, ri: number, mi: number, ci: number): ProgressState {
  const m = moduleState(isMine, ri, mi);
  if (m !== 'progress') return m;
  return ci === 0 ? 'done' : 'progress';
}

export function courseProgress(isMine: boolean, ri: number, mi: number, ci: number): number {
  const s = courseState(isMine, ri, mi, ci);
  if (s === 'done') return 100;
  if (s === 'progress') return IN_PROGRESS_PCT[ci] ?? 0;
  return 0;
}

export function pathPercent(path: CareerPath, isMine: boolean): number {
  let total = 0;
  let done = 0;
  path.rungs.forEach((r, ri) =>
    r.modules.forEach((m, mi) =>
      m.courses.forEach((_, ci) => {
        total++;
        if (courseState(isMine, ri, mi, ci) === 'done') done++;
      })
    )
  );
  return total ? Math.round((done / total) * 100) : 0;
}

export function moduleXp(path: CareerPath, ri: number, mi: number): number {
  return path.rungs[ri].modules[mi].courses.reduce((sum, c) => sum + xpFor(c.weight), 0);
}

export function courseId(pathId: string, ri: number, mi: number, ci: number): string {
  return `${pathId}.${ri}.${mi}.${ci}`;
}

/** Flattens a path into catalogue courses with placeholder status/progress. */
export function coursesForPath(path: CareerPath, isMine: boolean): Course[] {
  const out: Course[] = [];
  path.rungs.forEach((r, ri) =>
    r.modules.forEach((m, mi) =>
      m.courses.forEach((c, ci) => {
        out.push({
          id: courseId(path.id, ri, mi, ci),
          pathId: path.id,
          pathName: path.name,
          rungIndex: ri,
          rungName: r.name,
          moduleIndex: mi,
          module: m.title,
          title: c.title,
          weight: c.weight,
          xp: xpFor(c.weight),
          hours: COURSE_HOURS[c.weight - 1],
          lessons: COURSE_LESSONS[c.weight - 1],
          status: courseState(isMine, ri, mi, ci),
          progress: courseProgress(isMine, ri, mi, ci),
        });
      })
    )
  );
  return out;
}
