import { EnrolmentRequest, ProgressState } from '../models';

/** What a learner can do next with a course; the course page and the path drawer both show it. */
export type CourseAction = 'request' | 'pending' | 'start' | 'continue' | 'review';

export const COURSE_ACTION_LABEL: Record<CourseAction, string> = {
  request: 'Request enrolment',
  pending: 'Request pending',
  start: 'Start course',
  continue: 'Continue course',
  review: 'Review this course',
};

/**
 * Paid courses need an admin's approval before they start; approving starts them. Free ones
 * start straight away. A denied request can be sent again.
 */
export function courseAction(
  status: ProgressState,
  price: number,
  latest: EnrolmentRequest | null | undefined
): CourseAction {
  if (status === 'done') return 'review';
  if (status === 'progress') return 'continue';
  if (latest?.status === 'pending') return 'pending';
  return price > 0 ? 'request' : 'start';
}

/** The latest enrolment request for a course, whatever its outcome. */
export function latestRequest(
  requests: readonly EnrolmentRequest[],
  courseId: string
): EnrolmentRequest | null {
  return requests.find((r) => r.courseId === courseId) ?? null;
}

/** A denied request, shown only while the course is still not started. */
export function deniedRequest(
  status: ProgressState,
  latest: EnrolmentRequest | null
): EnrolmentRequest | null {
  return latest?.status === 'denied' && status === 'open' ? latest : null;
}
