import { CareerPath, PathModule, ProgressState } from '../../../core/models';
import {
  courseState,
  currentRungIndex,
  milestoneState,
  moduleState,
  moduleXp,
  nextCourse,
  PROGRESS_LABEL,
  rungState,
  sortedMilestones,
} from '../../../core/utils/path-progress.util';
import { tierFor, xpFor } from '../../../core/utils/tier.util';
import { DrawerAction, DrawerDetail, TreeContext, TreeRow } from '../models/path-tree.model';

export const AHEAD_LABEL = 'Ahead of your rung';

/** Unfinished work above the learner's rung: open to start, just ahead of where they are. */
export function isAhead(currentRung: number, ri: number, state: ProgressState): boolean {
  return currentRung >= 0 && ri > currentRung && state !== 'done';
}

/** Easiest and hardest tier in a module; null when it has no courses yet. */
function tierRange(mod: PathModule) {
  if (!mod.courses.length) return null;
  const weights = mod.courses.map((c) => c.weight);
  return { lo: tierFor(Math.min(...weights)), hi: tierFor(Math.max(...weights)) };
}

/** Where the learner is on their own path; nothing on paths they're only exploring. */
function position(path: CareerPath, ctx: TreeContext) {
  if (!ctx.mine) return { rung: -1, nextId: null };
  return {
    rung: currentRungIndex(path, ctx.records),
    nextId: nextCourse(path, ctx.records)?.id ?? null,
  };
}

export function buildTreeRows(path: CareerPath, ctx: TreeContext): TreeRow[] {
  const here = position(path, ctx);
  const milestones = sortedMilestones(path);
  const rows: TreeRow[] = [];
  path.rungs.forEach((r, ri) => {
    const rs = rungState(ctx.records, r);
    rows.push({
      type: 'rung',
      key: `r${ri}`,
      index: ri,
      name: r.name,
      state: rs,
      here: ri === here.rung,
    });

    r.modules.forEach((m, mi) => {
      const state = moduleState(ctx.records, m);
      const hardest = tierRange(m)?.hi;
      const done = m.courses.filter((c) => courseState(ctx.records, c) === 'done').length;
      rows.push({
        type: 'module',
        key: `m${ri}-${mi}`,
        rungIndex: ri,
        moduleIndex: mi,
        side: r.modules.length === 1 || mi % 2 === 0 ? 'left' : 'right',
        title: m.title,
        meta:
          `${m.courses.length} ${m.courses.length === 1 ? 'course' : 'courses'}` +
          (hardest ? ` · ${hardest.name}` : '') +
          (done ? ` · ${done} done` : ''),
        xp: moduleXp(m),
        state,
        rungState: rs,
        ahead: isAhead(here.rung, ri, state),
        next: m.courses.some((c) => c.id === here.nextId),
        tierLevel: hardest?.level ?? 1,
      });
    });

    milestones
      .filter((ms) => ms.afterRung === ri)
      .forEach((ms) =>
        rows.push({
          type: 'stage',
          key: `s-${ms.id}`,
          milestoneId: ms.id,
          title: ms.title,
          xp: ms.xp,
          state: milestoneState(path, ctx.records, ctx.signedOff, ms),
        })
      );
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
  ctx: TreeContext,
  ri: number,
  mi: number
): DrawerDetail | null {
  const rung = path.rungs[ri];
  const mod = rung?.modules[mi];
  if (!mod) return null;

  const here = position(path, ctx);
  const state = moduleState(ctx.records, mod);
  const tiers = tierRange(mod);
  const target = mod.courses.find((c) => courseState(ctx.records, c) !== 'done') ?? mod.courses[0];

  const action: DrawerAction = !target
    ? { label: 'No courses yet', toast: 'This module has no courses yet' }
    : state === 'done'
      ? { label: 'Write a review', link: '/dashboard', fragment: 'feed' }
      : state === 'progress'
        ? { label: 'Continue module', link: `/courses/${target.id}` }
        : { label: 'Start module', link: `/courses/${target.id}` };

  return {
    kind: 'module',
    kicker: `${path.name} · Rung ${ri + 1} · ${rung.name}`,
    title: mod.title,
    state,
    note: isAhead(here.rung, ri, state) ? AHEAD_LABEL : undefined,
    tierLevel: tiers?.hi.level,
    facts: [
      { label: 'XP', value: `+${moduleXp(mod)}` },
      { label: 'Courses', value: String(mod.courses.length) },
      {
        label: 'Difficulty',
        value: !tiers ? '–' : tiers.lo === tiers.hi ? tiers.lo.name : `${tiers.lo.name}+`,
      },
    ],
    listTitle: 'Courses in this module',
    list: mod.courses.map((c) => {
      const done = courseState(ctx.records, c) === 'done';
      return {
        chip: String(c.weight),
        tierLevel: tierFor(c.weight).level,
        title: c.title,
        end: done ? 'Done' : c.id === here.nextId ? 'Up next' : `+${xpFor(c.weight)} XP`,
        endDone: done,
        link: `/courses/${c.id}`,
      };
    }),
    peopleTitle: 'Completed by',
    people: peopleFrom(path, ri),
    action,
  };
}

export function stageDetail(
  path: CareerPath,
  ctx: TreeContext,
  milestoneId: string
): DrawerDetail | null {
  const milestones = sortedMilestones(path);
  const index = milestones.findIndex((m) => m.id === milestoneId);
  const milestone = milestones[index];
  if (!milestone) return null;
  const state = milestoneState(path, ctx.records, ctx.signedOff, milestone);

  const list = path.rungs.slice(0, milestone.afterRung + 1).flatMap((r, rj) =>
    r.modules.map((m) => {
      const s = moduleState(ctx.records, m);
      return { chip: String(rj + 1), chipState: s, title: m.title, end: PROGRESS_LABEL[s] };
    })
  );
  list.push({
    chip: '',
    chipState: state === 'done' ? 'done' : 'open',
    title: 'Manager sign-off',
    end: state === 'done' ? 'Signed off' : 'Pending',
  });

  return {
    kind: 'stage',
    kicker: `${path.name} · career stage`,
    title: milestone.title,
    state,
    facts: [
      { label: 'Reward', value: `+${milestone.xp} XP` },
      { label: 'Badge', value: `Stage ${index + 1}` },
      { label: 'After', value: `Rung ${milestone.afterRung + 1}` },
    ],
    listTitle: 'To reach this stage',
    list,
    peopleTitle: 'Already reached it',
    people: peopleFrom(path, milestone.afterRung + 1),
    action:
      state === 'done'
        ? { label: 'Stage reached', toast: 'You already hold this stage' }
        : state === 'progress'
          ? { label: 'Request sign-off', toast: 'Sign-off request sent to your manager' }
          : {
              label: 'View requirements',
              toast: 'Finish every module up to this stage, then ask your manager to sign off',
            },
  };
}
