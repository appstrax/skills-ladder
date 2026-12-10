// The learner progress the API stores and the browser shows. Shared so both sides agree on it.

import type { Learner } from './auth-messages';
import type { CharacterLook } from './character-look';

/** Who made an admin decision, when, and what they said. */
export interface AdminDecision {
  /** The admin's name. */
  by: string;
  /** ISO timestamp. */
  at: string;
  /** Reason or note; empty when none was given. */
  note: string;
}

/** A decision on an earlier request or submission for the same course. */
export interface PastDecision extends AdminDecision {
  outcome: 'approved' | 'denied' | 'verified' | 'rejected';
}

/** Proof of finishing: a link, or an uploaded certificate the API serves by completion id. */
export type CompletionProof =
  { kind: 'link'; url: string } | { kind: 'file'; name: string; type: string };

export type CompletionStatus = 'pending' | 'verified' | 'rejected';

/**
 * A learner's claim to have finished a course. The course only counts as finished, with its XP,
 * once an admin verifies it.
 */
export interface CompletionClaim {
  id: number;
  status: CompletionStatus;
  /** ISO timestamp. */
  submittedAt: string;
  proof: CompletionProof;
  /** Null while it waits for an admin. */
  review: AdminDecision | null;
  /** Reviews of earlier submissions, oldest first. */
  history: PastDecision[];
}

/**
 * A learner's record of one course. Kept even when the course is later moved or removed from
 * the ladder, so finished work and its XP are never lost.
 */
export interface CourseRecord {
  title: string;
  xp: number;
  /** 0–100; 100 means finished. */
  progress: number;
  /** YYYY-MM-DD; null until finished, or when the date isn't known (seeded progress). */
  finishedOn: string | null;
  /** The latest claim that they finished, if any. */
  completion?: CompletionClaim;
}

export type RequestStatus = 'pending' | 'approved' | 'denied';

/** A learner's request to enrol on a course, approved or denied by an admin. */
export interface EnrolmentRequest {
  id: number;
  courseId: string;
  reason: string;
  /** Preferred start, as chosen in the request form. */
  start: string;
  /** YYYY-MM-DD */
  requestedOn: string;
  status: RequestStatus;
  /** Null while the request is pending. */
  decision: AdminDecision | null;
  /** Decisions on earlier requests for the same course, oldest first. */
  history: PastDecision[];
}

export interface PersonalityResult {
  /** Four-letter type, e.g. INTJ. */
  code: string;
  /** Type with the closest-run scale flipped, or null when no scale was close. */
  closeCode: string | null;
}

/** One pair of opposite statements in the personality test. The learner answers 1 (left) to 5 (right). */
export interface PersonalityQuestion {
  id: number;
  leftTrait: string;
  rightTrait: string;
}

/** Everything the API keeps about one learner's climb. */
export interface LearnerSnapshot {
  personality: PersonalityResult | null;
  characterId: string | null;
  /** How they dressed the character; null when they chose before looks existed. */
  characterLook: CharacterLook | null;
  pathId: string | null;
  pathChosen: boolean;
  onboarded: boolean;
  /** XP earned outside courses (onboarding, challenges, reviews) plus verified course XP. */
  bonusXp: number;
  /** YYYY-MM-DD the daily challenge was last done. */
  dailyDoneOn: string | null;
  companyDone: string[];
  courseRecords: Record<string, CourseRecord>;
  /** The latest request per course. */
  enrolmentRequests: EnrolmentRequest[];
  signedOff: string[];
}

/** Profile fields a learner sets themselves. Omitted fields stay as they are. */
export interface ProfileChange {
  personality?: PersonalityResult | null;
  characterId?: string | null;
  characterLook?: CharacterLook | null;
  onboarded?: boolean;
  /** Today's daily challenge, done: its XP counts once per day, by the API's date. */
  dailyDone?: { xp: number };
  /** Company onboarding courses finished: each earns COMPANY_COURSE_XP once. */
  companyDone?: string[];
  /** Something done on the team feed; the API decides its XP (FEED_XP) and caps it per day. */
  feedXp?: FeedAction;
}

/** Choosing a path. The API adds placeholder progress for a learner's first path itself. */
export interface ChoosePath {
  pathId: string;
}

/** A new completion: a link, or a certificate file as base64. */
export type NewCompletionProof =
  { kind: 'link'; url: string } | { kind: 'file'; name: string; type: string; base64: string };

/** A learner as an admin sees them: account and climb. */
export interface LearnerDetail {
  learner: Learner;
  snapshot: LearnerSnapshot;
}

/** Who a review item belongs to. */
export interface LearnerRef {
  id: number;
  name: string;
}

/** A pending or decided request, as the admin review lists show it. */
export interface RequestReview {
  id: number;
  learner: LearnerRef;
  courseId: string;
  courseTitle: string;
  reason: string;
  start: string;
  requestedOn: string;
  status: RequestStatus;
  decision: AdminDecision | null;
  history: PastDecision[];
}

/** A pending or reviewed completion, as the admin review lists show it. */
export interface CompletionReview {
  id: number;
  learner: LearnerRef;
  courseId: string;
  courseTitle: string;
  xp: number;
  submittedAt: string;
  proof: CompletionProof;
  status: CompletionStatus;
  review: AdminDecision | null;
  history: PastDecision[];
}

/** Everything waiting for an admin, oldest first, plus the latest decisions. */
export interface ReviewQueue {
  requests: RequestReview[];
  completions: CompletionReview[];
  decidedRequests: RequestReview[];
  reviewedCompletions: CompletionReview[];
}

export const MAX_CERTIFICATE_BYTES = 1024 * 1024;
export const CERTIFICATE_TYPES = ['application/pdf', 'image/png', 'image/jpeg'];
/** Highest XP one course can carry (10 points × 100). */
export const MAX_COURSE_XP = 1000;
/** XP for each company onboarding course. */
export const COMPANY_COURSE_XP = 100;
/** The company onboarding courses: only these earn COMPANY_COURSE_XP. */
export const COMPANY_COURSE_IDS = ['time-tracker', 'code-capsules', 'cadence', 'appstrax-policy'];

export type FeedAction = 'comment' | 'review';
/** XP for each thing done on the team feed. */
export const FEED_XP: Record<FeedAction, number> = { comment: 5, review: 25 };
/** Most team-feed XP one day can earn. */
export const MAX_FEED_XP_PER_DAY = 100;
/** Most XP a daily challenge can award. */
export const MAX_DAILY_XP = 200;
