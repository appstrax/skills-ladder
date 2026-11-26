import { CareerPath } from '../../../core/models';
import {
  courseId,
  courseState,
  moduleState,
  moduleXp,
  PROGRESS_LABEL,
  rungState,
  STAGE_AFTER_RUNG,
  STAGE_REWARD_XP,
} from '../../../core/utils/path-progress.util';
import { tierFor } from '../../../core/utils/tier.util';
import { DrawerAction, DrawerDetail, TreeRow } from '../models/path-tree.model';

export function buildTreeRows(path: CareerPath, isMine: boolean): TreeRow[] {
  const rows: TreeRow[] = [];
  path.rungs.forEach((r, ri) => {
    const rs = rungState(isMine, ri);
    rows.push({ type: 'rung', key: `r${ri}`, index: ri, name: r.name, state: rs });

    r.modules.forEach((m, mi) => {
      const weights = m.courses.map((c) => c.weight);
      const hardest = tierFor(Math.max(...weights));
      const done = m.courses.filter((_, ci) => courseState(isMine, ri, mi, ci) === 'done').length;
      rows.push({
        type: 'module',
        key: `m${ri}-${mi}`,
        rungIndex: ri,
        moduleIndex: mi,
        side: r.modules.length === 1 || mi % 2 === 0 ? 'left' : 'right',
        title: m.title,
        meta:
          `${m.courses.length} ${m.courses.length === 1 ? 'course' : 'courses'} · ${hardest.name}` +
          (done ? ` · ${done} done` : ''),
        xp: moduleXp(path, ri, mi),
        state: moduleState(isMine, ri, mi),
        rungState: rs,
        tierLevel: hardest.level,
      });
    });

    const stage = STAGE_AFTER_RUNG[ri];
    if (stage != null) {
      rows.push({
        type: 'stage',
        key: `s${ri}`,
        rungIndex: ri,
        title: path.stages[stage],
        xp: STAGE_REWARD_XP[stage],
        state: rs,
      });
    }
  });
  return rows;
}

function peopleFrom(path: CareerPath, fromRung: number): string[] {
  return path.people
    .slice(fromRung)
    .flat()
    .filter((x) => x !== 'JD')
    .slice(0, 10);
}

export function moduleDetail(
  path: CareerPath,
  isMine: boolean,
  ri: number,
  mi: number
): DrawerDetail | null {
  const rung = path.rungs[ri];
  const mod = rung?.modules[mi];
  if (!mod) return null;

  const state = moduleState(isMine, ri, mi);
  const weights = mod.courses.map((c) => c.weight);
  const lo = tierFor(Math.min(...weights));
  const hi = tierFor(Math.max(...weights));
  const firstOpen = mod.courses.findIndex((_, ci) => courseState(isMine, ri, mi, ci) !== 'done');
  const targetCourse = courseId(path.id, ri, mi, Math.max(0, firstOpen));

  const action: DrawerAction =
    state === 'done'
      ? { label: 'Write a review', link: '/dashboard', fragment: 'feed' }
      : state === 'progress'
        ? { label: 'Continue module', link: `/courses/${targetCourse}` }
        : state === 'locked'
          ? { label: 'See what unlocks it', link: `/courses/${targetCourse}` }
          : { label: 'Start module', link: `/courses/${targetCourse}` };

  return {
    kind: 'module',
    kicker: `${path.name} · Rung ${ri + 1} · ${rung.name}`,
    title: mod.title,
    state,
    tierLevel: hi.level,
    facts: [
      { label: 'XP', value: `+${moduleXp(path, ri, mi)}` },
      { label: 'Courses', value: String(mod.courses.length) },
      { label: 'Difficulty', value: lo.name === hi.name ? lo.name : `${lo.name}+` },
    ],
    listTitle: 'Courses in this module',
    list: mod.courses.map((c, ci) => {
      const done = courseState(isMine, ri, mi, ci) === 'done';
      return {
        chip: String(c.weight),
        tierLevel: tierFor(c.weight).level,
        title: c.title,
        end: done ? 'Done' : `+${c.weight * 100} XP`,
        endDone: done,
      };
    }),
    peopleTitle: 'Completed by',
    people: peopleFrom(path, ri),
    action,
  };
}

export function stageDetail(path: CareerPath, isMine: boolean, ri: number): DrawerDetail | null {
  const stage = STAGE_AFTER_RUNG[ri];
  if (stage == null) return null;
  const state = rungState(isMine, ri);

  const list = path.rungs.slice(0, ri + 1).flatMap((r, rj) =>
    r.modules.map((m, mj) => {
      const s = moduleState(isMine, rj, mj);
      return { chip: String(rj + 1), chipState: s, title: m.title, end: PROGRESS_LABEL[s] };
    })
  );
  list.push({ chip: '', chipState: 'open', title: 'Manager sign-off', end: 'Pending' });

  return {
    kind: 'stage',
    kicker: `${path.name} · career stage`,
    title: path.stages[stage],
    state,
    facts: [
      { label: 'Reward', value: `+${STAGE_REWARD_XP[stage]} XP` },
      { label: 'Badge', value: `Stage ${stage + 1}` },
      { label: 'Unlocks', value: `Rung ${Math.min(ri + 2, 6)}` },
    ],
    listTitle: 'To reach this stage',
    list,
    peopleTitle: 'Already reached it',
    people: peopleFrom(path, ri + 1),
    action:
      state === 'done'
        ? { label: 'Stage reached', toast: 'You already hold this stage' }
        : state === 'progress'
          ? { label: 'Request sign-off', toast: 'Sign-off request sent to your manager' }
          : { label: 'View requirements', toast: 'Finish every module above to unlock this stage' },
  };
}
