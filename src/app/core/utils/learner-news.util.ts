import { COMPANY_COURSE_XP, type LearnerSnapshot } from '@shared/learner-api';

/** Something an admin decided that the learner should hear about. */
export interface LearnerNotice {
  title: string;
  detail: string;
  link: string;
}

/**
 * What changed for the learner since `since` (the latest decision time already seen, '' when
 * none had been made): decisions to tell them about, and verified courses whose path tree
 * animation should play. Nothing on the first sync (null), so a new browser doesn't replay old
 * news.
 */
export function newsSince(
  snapshot: LearnerSnapshot,
  since: string | null,
  titleOf: (courseId: string) => string
): { notices: LearnerNotice[]; celebrate: string[] } {
  const notices: LearnerNotice[] = [];
  const celebrate: string[] = [];
  if (since === null) return { notices, celebrate };
  const isNew = (at: string | undefined) => !!at && at > since;

  for (const r of snapshot.enrolmentRequests) {
    if (!r.decision || !isNew(r.decision.at)) continue;
    const link = `/courses/${r.courseId}`;
    const title = titleOf(r.courseId);
    if (r.status === 'approved') {
      notices.push({ title: 'Enrolment approved', detail: `You can start ${title} now`, link });
    } else if (r.status === 'denied') {
      const why = r.decision.note ? `: ${r.decision.note}` : '';
      notices.push({ title: 'Enrolment not approved', detail: `${title}${why}`, link });
    }
  }
  for (const [courseId, record] of Object.entries(snapshot.courseRecords)) {
    const claim = record.completion;
    if (!claim?.review || !isNew(claim.review.at)) continue;
    const link = `/courses/${courseId}`;
    if (claim.status === 'verified') {
      celebrate.push(courseId);
      notices.push({
        title: 'Course verified',
        detail: `${record.title} is finished · +${record.xp} XP`,
        link,
      });
    } else if (claim.status === 'rejected') {
      notices.push({
        title: 'Completion not verified',
        detail: `${record.title}: ${claim.review.note}`,
        link,
      });
    }
  }
  for (const [courseId, claim] of Object.entries(snapshot.onboarding)) {
    if (!claim.review || !isNew(claim.review.at)) continue;
    const link = `/company-onboarding/${courseId}`;
    const title = titleOf(courseId);
    if (claim.status === 'verified') {
      celebrate.push(courseId);
      notices.push({
        title: 'Onboarding course verified',
        detail: `${title} is done · +${COMPANY_COURSE_XP} XP`,
        link,
      });
    } else if (claim.status === 'rejected') {
      notices.push({
        title: 'Onboarding proof sent back',
        detail: `${title}: ${claim.review.note}`,
        link,
      });
    }
  }
  return { notices, celebrate };
}

/**
 * The newest decision time in the snapshot, by the API's clock, or '' when there are none. The
 * next sync announces only decisions after it, so the browser's clock never matters.
 */
export function latestDecisionAt(snapshot: LearnerSnapshot): string {
  const times = [
    ...snapshot.enrolmentRequests.flatMap((r) => [r.decision?.at, ...r.history.map((h) => h.at)]),
    ...Object.values(snapshot.courseRecords).flatMap((r) => [
      r.completion?.review?.at,
      ...(r.completion?.history.map((h) => h.at) ?? []),
    ]),
    ...Object.values(snapshot.onboarding).flatMap((c) => [
      c.review?.at,
      ...c.history.map((h) => h.at),
    ]),
  ];
  return times.reduce<string>((latest, at) => (at && at > latest ? at : latest), '');
}
