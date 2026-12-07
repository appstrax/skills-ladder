import type { Mentor, MentorChoice } from '@shared/mentor-api';
import { MAX_TOPIC_MENTORS } from '@shared/mentor-rules';

/**
 * What a mentor card offers:
 * - choose: the main button is live
 * - chosen: this is already one of your mentors
 * - self: it's you
 * - path-locked: you have not chosen a path yet
 * - other-path: a path mentor for a path that isn't yours
 * - topic-full: you already have the maximum number of topic mentors
 */
export type MentorCardState =
  'choose' | 'chosen' | 'self' | 'path-locked' | 'other-path' | 'topic-full';

export interface MentorCardContext {
  myUserId: number | null;
  /** The learner's chosen path id; null while the path is locked or not chosen. */
  myPathId: string | null;
  choices: MentorChoice[];
}

export function mentorCardState(mentor: Mentor, ctx: MentorCardContext): MentorCardState {
  if (mentor.id === ctx.myUserId) return 'self';
  if (ctx.choices.some((c) => c.mentor.profileId === mentor.profileId)) return 'chosen';
  if (mentor.kind === 'path') {
    if (!ctx.myPathId) return 'path-locked';
    return mentor.area === ctx.myPathId ? 'choose' : 'other-path';
  }
  const topics = ctx.choices.filter((c) => c.kind === 'topic').length;
  return topics >= MAX_TOPIC_MENTORS ? 'topic-full' : 'choose';
}

/** The text shown in place of the choose button when it is not live. */
export const BLOCKED_LABELS: Record<Exclude<MentorCardState, 'choose' | 'chosen'>, string> = {
  self: "That's you",
  'path-locked': 'Unlocks with your path',
  'other-path': 'Mentors on another path',
  'topic-full': `You have ${MAX_TOPIC_MENTORS} topic mentors`,
};
