import type { StageRequest } from '@shared/learner-api';

import { CareerPath, Milestone, ProgressState } from '../../../core/models';
import {
  AHEAD_LABEL,
  courseState,
  currentRungIndex,
  isAhead,
  milestoneState,
  nextCourse,
  PROGRESS_LABEL,
  rungState,
  sortedMilestones,
} from '../../../core/utils/path-progress.util';
import { EnrolmentRequest } from '../../../core/models';
import {
  COURSE_ACTION_LABEL,
  CourseAction,
  courseAction,
  deniedRequest,
  latestRequest,
} from '../../../core/utils/course-action.util';
import { tierFor, xpFor } from '../../../core/utils/tier.util';
import { DrawerAction, DrawerDetail, TreeContext, TreeRung } from '../models/path-tree.model';
import { findCourse } from './ladder-edit.util';

/** Where the learner is on their own path; nothing on paths they're only exploring. */
function position(path: CareerPath, ctx: TreeContext) {
  if (!ctx.mine) return { rung: -1, nextId: null };
  return {
    rung: currentRungIndex(path, ctx.records),
    nextId: nextCourse(path, ctx.records)?.id ?? null,
  };
}

export function buildTree(path: CareerPath, ctx: TreeContext): TreeRung[] {
  const here = position(path, ctx);
  const milestones = sortedMilestones(path);
  return path.rungs.map((r, ri) => ({
    index: ri,
    name: r.name,
    state: rungState(ctx.records, r),
    here: ri === here.rung,
    courses: r.courses.map((c, ci) => {
      const state = courseState(ctx.records, c);
      const tier = tierFor(c.weight);
      return {
        id: c.id,
        title: c.title,
        meta: `${tier.name} · ${c.weight}/10`,
        xp: xpFor(c.weight),
        state,
        tierLevel: tier.level,
        side: ci % 2 === 0 ? 'left' : 'right',
        ahead: isAhead(here.rung, ri, state),
        next: c.id === here.nextId,
        archived: c.archived,
      };
    }),
    stages: milestones
      .filter((m) => m.afterRung === ri)
      .map((m) => ({
        id: m.id,
        title: m.title,
        xp: m.xp,
        state: milestoneState(path, ctx.records, ctx.signedOff, m),
      })),
  }));
}

function peopleFrom(path: CareerPath, fromRung: number): string[] {
  return path.people
    .slice(fromRung)
    .flat()
    .filter((x) => x !== 'JD')
    .slice(0, 10);
}

/** `requests` are the learner's enrolment requests, so the drawer matches the course page. */
export function courseDetail(
  path: CareerPath,
  ctx: TreeContext,
  id: string,
  requests: readonly EnrolmentRequest[] = []
): DrawerDetail | null {
  const at = findCourse(path, id);
  if (!at) return null;
  const { ri, course } = at;
  const rung = path.rungs[ri];
  const here = position(path, ctx);
  const state = courseState(ctx.records, course);
  const tier = tierFor(course.weight);

  // The same action as the course page, so the two never disagree.
  const latest = latestRequest(requests, id);
  const action = drawerAction(courseAction(state, course.price, latest), id);
  const denied = deniedRequest(state, latest);

  return {
    kind: 'course',
    kicker: `${path.name} · Rung ${ri + 1} · ${rung.name}`,
    title: course.title,
    state,
    note: isAhead(here.rung, ri, state) ? AHEAD_LABEL : undefined,
    tierLevel: tier.level,
    facts: [
      { label: 'XP', value: `+${xpFor(course.weight)}` },
      { label: 'Points', value: `${course.weight}/10` },
      { label: 'Difficulty', value: tier.name },
    ],
    listTitle: 'Also on this rung',
    list: rung.courses
      .filter((c) => c.id !== id)
      .map((c) => {
        const cs = courseState(ctx.records, c);
        const status =
          cs === 'progress'
            ? `${PROGRESS_LABEL.progress} · ${ctx.records[c.id]?.progress ?? 0}%`
            : cs === 'open' && c.id === here.nextId
              ? 'Up next'
              : PROGRESS_LABEL[cs];
        return {
          chip: cs === 'done' ? '✓' : '',
          chipState: cs,
          title: c.title,
          status,
          end: cs === 'done' ? 'Done' : `+${xpFor(c.weight)} XP`,
          endDone: cs === 'done',
          link: `/courses/${c.id}`,
        };
      }),
    peopleTitle: 'Completed by',
    people: peopleFrom(path, ri),
    action,
    enrolment:
      course.price > 0 && state === 'open'
        ? {
            courseId: id,
            price: course.price,
            deniedNote: denied ? denied.decision?.note || 'No reason was given.' : undefined,
          }
        : undefined,
  };
}

function drawerAction(next: CourseAction, courseId: string): DrawerAction {
  const label = COURSE_ACTION_LABEL[next];
  switch (next) {
    case 'review':
      return { label, link: '/dashboard', fragment: 'feed' };
    // The course page has the lessons and the "Mark as finished" form.
    case 'continue':
      return { label, link: `/courses/${courseId}` };
    default:
      return { label, course: next, courseId };
  }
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
  const request = ctx.stageRequests?.find((r) => r.stageId === milestoneId);
  // A held stage needs nothing more; an older decline only matters while the stage isn't held.
  const asked = state === 'done' ? undefined : request?.status;

  const list = path.rungs.slice(0, milestone.afterRung + 1).map((r, rj) => {
    const s = rungState(ctx.records, r);
    return { chip: String(rj + 1), chipState: s, title: r.name, end: PROGRESS_LABEL[s] };
  });
  list.push({
    chip: '',
    chipState: state === 'done' ? 'done' : 'open',
    title: 'Manager sign-off',
    end:
      state === 'done'
        ? 'Signed off'
        : asked === 'pending'
          ? 'Requested'
          : asked === 'declined'
            ? 'Declined'
            : 'Pending',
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
    action: stageAction(state, asked, milestoneId, earlierToAsk(milestones, index, ctx)),
    declinedNote:
      asked === 'declined' ? request!.decision?.note || 'No reason was given.' : undefined,
  };
}

/** The first earlier stage neither held nor waiting: it must be asked for first. */
function earlierToAsk(milestones: Milestone[], index: number, ctx: TreeContext): Milestone | null {
  const waiting = (id: string) =>
    ctx.stageRequests?.some((r) => r.stageId === id && r.status === 'pending') ?? false;
  return (
    milestones.slice(0, index).find((m) => !ctx.signedOff.includes(m.id) && !waiting(m.id)) ?? null
  );
}

function stageAction(
  state: ProgressState,
  asked: StageRequest['status'] | undefined,
  stageId: string,
  earlier: Milestone | null
): DrawerAction {
  if (state === 'done') return { label: 'Stage reached', toast: 'You already hold this stage' };
  if (asked === 'pending') return { label: 'Sign-off requested', stage: 'pending', stageId };
  // Stages are signed off in ladder order, as the API insists.
  if (state === 'progress' && earlier) {
    return {
      label: `Ask for ${earlier.title} first`,
      toast: `Career stages are signed off in ladder order: ask for ${earlier.title} first.`,
    };
  }
  // A request can wait while the ladder changes under it, so it shows before readiness.
  if (state === 'progress') {
    const label = asked === 'declined' ? 'Request sign-off again' : 'Request sign-off';
    return { label, stage: 'request', stageId };
  }
  return {
    label: 'View requirements',
    toast: 'Finish every course up to this stage, then ask your manager to sign off',
  };
}
