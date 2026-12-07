/** Mentor rules shared by the browser and the API, so both reject the same input. */

export type MentorKind = 'path' | 'topic';

export const MENTOR_KINDS: readonly MentorKind[] = ['path', 'topic'];

/** Topics people can mentor on. Paths are career path ids (see career-paths.data.ts). */
export const MENTOR_TOPICS: readonly string[] = [
  'Kubernetes',
  'Terraform',
  'Docker',
  'Threat modelling',
  'Code Capsules',
  'Incident response',
];

export const MAX_TOPIC_MENTORS = 3;
export const BIO_MIN = 10;
export const BIO_MAX = 280;
export const NOTE_MAX = 280;
export const SUBJECT_MAX = 160;
export const QUESTION_MIN = 5;
export const QUESTION_MAX = 2000;

/**
 * Career paths someone can mentor. Kept in step with SEED_LADDERS in
 * src/app/core/data/career-paths.data.ts (a spec checks they match).
 */
export const MENTOR_PATH_IDS: readonly string[] = [
  'customer-rollout',
  'platform-engineering',
  'cloud-operations',
  'security',
  'solutions-architecture',
];

export const MENTOR_MESSAGES = {
  kind: 'Choose path or topic.',
  area: 'Choose a path or topic to mentor.',
  bio: `Write a short bio (${BIO_MIN} to ${BIO_MAX} characters).`,
  note: `Keep the note under ${NOTE_MAX} characters.`,
  subject: `Keep the subject under ${SUBJECT_MAX} characters.`,
  question: `Write a question (${QUESTION_MIN} to ${QUESTION_MAX} characters).`,
  answer: `Write an answer (${QUESTION_MIN} to ${QUESTION_MAX} characters).`,
  self: 'You cannot choose or ask yourself.',
  otherPath: 'Choose a path mentor from your own path.',
  topicCap: `You can have up to ${MAX_TOPIC_MENTORS} topic mentors.`,
  duplicate: 'You already chose this mentor.',
  notFound: 'That mentor or request no longer exists.',
  answered: 'That question already has an answer.',
  alreadyMentors: 'They already mentor that area.',
  alreadyRecommended: 'You already suggested that. They can opt in from your notification.',
} as const;

/** A readable label for an area: platform-engineering becomes Platform Engineering. */
export function areaLabel(kind: MentorKind, area: string): string {
  if (kind === 'topic') return area;
  return area
    .split('-')
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ');
}

export function isMentorKind(value: unknown): value is MentorKind {
  return value === 'path' || value === 'topic';
}

/** True when `area` is valid for `kind`: a path id for paths, a known topic for topics. */
export function isValidArea(kind: MentorKind, area: unknown): area is string {
  if (typeof area !== 'string') return false;
  return kind === 'path' ? MENTOR_PATH_IDS.includes(area) : MENTOR_TOPICS.includes(area);
}

/** Trims and checks length; returns the clean text or null. */
export function cleanText(value: unknown, min: number, max: number): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return text.length >= min && text.length <= max ? text : null;
}

export interface MentorProfileInput {
  kind: MentorKind;
  area: string;
  bio: string;
}

export type Validation<T> = { ok: true; value: T } | { ok: false; errors: Record<string, string> };

export function validateMentorProfile(input: unknown): Validation<MentorProfileInput> {
  const raw = (input ?? {}) as Record<string, unknown>;
  const errors: Record<string, string> = {};
  const kind = raw['kind'];
  if (!isMentorKind(kind)) errors['kind'] = MENTOR_MESSAGES.kind;
  else if (!isValidArea(kind, raw['area'])) errors['area'] = MENTOR_MESSAGES.area;
  const bio = cleanText(raw['bio'], BIO_MIN, BIO_MAX);
  if (bio === null) errors['bio'] = MENTOR_MESSAGES.bio;
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { kind: kind as MentorKind, area: raw['area'] as string, bio: bio! } };
}
