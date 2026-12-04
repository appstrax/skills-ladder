/** Shapes the mentors and notifications API returns. Shared so the client and server agree. */
import type { MentorKind } from './mentor-rules';

/** Someone else in the company. Never carries an email address. */
export interface Person {
  id: number;
  firstName: string;
  lastName: string;
  initials: string;
}

export interface Mentor extends Person {
  /** The mentor profile id (one person can mentor several areas). */
  profileId: number;
  kind: MentorKind;
  area: string;
  bio: string;
  mentees: number;
  answered: number;
}

export type ChoiceStatus = 'pending' | 'accepted' | 'declined' | 'ended';

export interface MentorChoice {
  id: number;
  kind: MentorKind;
  status: ChoiceStatus;
  mentor: Mentor;
}

export interface MyMentorProfile {
  id: number;
  kind: MentorKind;
  area: string;
  bio: string;
}

export interface Recommendation {
  id: number;
  from: Person;
  kind: MentorKind;
  area: string;
  note: string;
}

export interface MyMentors {
  choices: MentorChoice[];
  profiles: MyMentorProfile[];
  recommendations: Recommendation[];
}

export interface Build {
  id: number;
  title: string;
  context: string;
  by: Person;
  createdAt: string;
}

export interface MentorRequest {
  id: number;
  kind: MentorKind;
  area: string;
  status: ChoiceStatus;
  mentee: Person;
  createdAt: string;
}

export interface Question {
  id: number;
  from: Person;
  to: Person;
  subject: string;
  body: string;
  answer: string | null;
  createdAt: string;
  answeredAt: string | null;
}

export interface MentorInbox {
  requests: MentorRequest[];
  /** Questions sent to me. */
  questions: Question[];
  /** Questions I sent. */
  asked: Question[];
}

export interface ServerNotification {
  id: number;
  kind: string;
  title: string;
  detail: string;
  link: string;
  unread: boolean;
  createdAt: string;
}
