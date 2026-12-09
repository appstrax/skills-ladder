import {
  CommunityComment,
  CommunityPost,
  FeedSort,
  FeedTab,
  PostDraft,
  PostKind,
} from '../models/community.model';

export const TITLE_MIN = 5;
export const TITLE_MAX = 120;
export const BODY_MIN = 10;
export const BODY_MAX = 2000;
/** Completed and starting posts are updates, so their text is optional and shorter. */
export const NOTE_MAX = 1000;
export const COMMENT_MAX = 1000;
export const REVIEW_MAX = 1000;
export const MAX_TAGS = 5;
export const TAG_MAX = 30;

/** Topics offered next to the career paths when labelling a post. */
export const TOPIC_LABELS = ['General', 'Career', 'Certifications', 'Tips', 'Tools', 'Soft skills'];

export const KIND_LABEL: Record<PostKind, string> = {
  completed: 'Completed',
  starting: 'Starting',
  question: 'Question',
  discussion: 'Discussion',
  review: 'Review',
};

export const TAB_LABEL: Record<FeedTab, string> = {
  all: 'All',
  achievements: 'Achievements',
  questions: 'Questions',
  discussions: 'Discussions',
  reviews: 'Reviews',
};

const TAB_IDS = ['all', 'achievements', 'questions', 'discussions', 'reviews'] as const;
const TAB_KINDS: Record<FeedTab, readonly PostKind[] | null> = {
  all: null,
  achievements: ['completed', 'starting'],
  questions: ['question'],
  discussions: ['discussion'],
  reviews: ['review'],
};

/** The key labels are compared by, so "Cyber security" and "cyber Security" are one label. */
export const labelKey = (label: string): string => label.trim().toLowerCase();

/**
 * Turns "security, #Cloud  &  DevOps" into ["Security", "Cloud & DevOps"]: split on commas,
 * tidied, first letter capitalised, one of each, at most MAX_TAGS.
 */
export function parseTags(text: string): string[] {
  const seen = new Set<string>();
  const labels: string[] = [];
  for (const part of text.split(/[,\n]+/)) {
    const clean = part
      .replace(/^[#\s]+/, '')
      .replace(/[^\p{L}\p{N} &/+.-]/gu, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, TAG_MAX)
      .trim();
    if (!clean || seen.has(labelKey(clean))) continue;
    seen.add(labelKey(clean));
    labels.push(clean[0].toUpperCase() + clean.slice(1));
  }
  return labels.slice(0, MAX_TAGS);
}

export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

/** Whether a link points straight at a picture, so the post can show it instead of a link. */
export function isImageUrl(value: string): boolean {
  try {
    return isHttpUrl(value) && /\.(png|jpe?g|gif|webp)$/i.test(new URL(value).pathname);
  } catch {
    return false;
  }
}

const needsTitle = (kind: PostKind) => kind === 'question' || kind === 'discussion';

/** The first thing wrong with a title and body for this kind of post, or null when fine. */
export function textError(kind: PostKind, title: string, body: string): string | null {
  const t = title.trim();
  const b = body.trim();
  if (needsTitle(kind)) {
    if (t.length < TITLE_MIN) return `Give your post a title of at least ${TITLE_MIN} characters.`;
    if (t.length > TITLE_MAX) return `Keep the title to ${TITLE_MAX} characters or fewer.`;
    if (b.length < BODY_MIN) return `Write at least ${BODY_MIN} characters in the body.`;
    if (b.length > BODY_MAX) return `Keep the body to ${BODY_MAX} characters or fewer.`;
  } else if (b.length > NOTE_MAX) {
    return `Keep your note to ${NOTE_MAX} characters or fewer.`;
  }
  return null;
}

/** The first thing wrong with a draft, or null when it can be posted. */
export function draftError(draft: PostDraft, courseExists: (id: string) => boolean): string | null {
  const text = textError(draft.kind, draft.title, draft.body);
  if (text) return text;
  if (draft.kind === 'completed' || draft.kind === 'starting') {
    if (!draft.courseId || !courseExists(draft.courseId)) return 'Pick a course from the catalogue.';
  }
  const link = draft.certificateUrl.trim();
  if (draft.kind === 'completed' && link && !isHttpUrl(link)) {
    return 'The certificate link must start with http:// or https://.';
  }
  if (draft.kind === 'starting' && draft.targetDate && !/^\d{4}-\d{2}-\d{2}$/.test(draft.targetDate)) {
    return 'Pick a valid target date.';
  }
  return null;
}

export const postScore = (post: CommunityPost): number => post.likes.length + post.congrats.length;

/** Posts for a tab and tag, ordered newest first or by likes (newest first among ties). */
export function applyFeed(
  posts: readonly CommunityPost[],
  tab: FeedTab,
  tag: string | null,
  sort: FeedSort
): CommunityPost[] {
  const kinds = TAB_KINDS[tab];
  const key = tag ? labelKey(tag) : null;
  return posts
    .filter((p) => (!kinds || kinds.includes(p.kind)) && (key === null || p.tags.some((t) => labelKey(t) === key)))
    .sort((a, b) =>
      sort === 'top'
        ? postScore(b) - postScore(a) || b.createdAt - a.createdAt
        : b.createdAt - a.createdAt
    );
}

/** Every label in use with how many posts carry it, the most used first. */
export function tagCounts(posts: readonly CommunityPost[]): { tag: string; count: number }[] {
  const counts = new Map<string, { tag: string; count: number }>();
  for (const p of posts) {
    for (const t of p.tags) {
      const entry = counts.get(labelKey(t)) ?? { tag: t, count: 0 };
      entry.count++;
      counts.set(labelKey(t), entry);
    }
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

/** How many labels the filter lists before anything is typed in the label search. */
export const TOP_LABELS = 3;

/**
 * The labels to list. With nothing typed: the first `limit` (the caller passes them most used
 * first). With a search: every label whose name contains it, ignoring case. The label `keep`
 * (the one being filtered on) is always listed.
 */
export function matchLabels<T extends { tag: string }>(
  labels: readonly T[],
  query: string,
  keep: string | null = null,
  limit: number = TOP_LABELS,
): T[] {
  const needle = labelKey(query.replace(/^#/, ''));
  const kept = keep === null ? null : labelKey(keep);
  return labels.filter(
    (l, i) =>
      (needle ? labelKey(l.tag).includes(needle) : i < limit) || labelKey(l.tag) === kept,
  );
}

/** How many posts each tab holds (within the active label, if any). */
export function tabCounts(posts: readonly CommunityPost[], tag: string | null = null): Record<FeedTab, number> {
  const counts: Record<FeedTab, number> = { all: 0, achievements: 0, questions: 0, discussions: 0, reviews: 0 };
  const key = tag === null ? null : labelKey(tag);
  for (const p of posts) {
    if (key !== null && !p.tags.some((t) => labelKey(t) === key)) continue;
    for (const tab of TAB_IDS) if (TAB_KINDS[tab]?.includes(p.kind) ?? true) counts[tab]++;
  }
  return counts;
}

const isText = (v: unknown): v is string => typeof v === 'string';
const isNullableText = (v: unknown): v is string | null => v === null || typeof v === 'string';
const isTexts = (v: unknown): v is string[] => Array.isArray(v) && v.every(isText);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** A saved link must still be http(s) or empty; storage can be edited by hand. */
const isSafeLink = (v: unknown): boolean => v === null || (isText(v) && isHttpUrl(v));
const isRating = (v: unknown): boolean =>
  v === undefined || v === null || (isNum(v) && Number.isInteger(v) && v >= 1 && v <= 5);

function isAuthor(a: unknown): boolean {
  const x = a as Record<string, unknown> | null;
  return (
    !!x && isText(x['id']) && isText(x['name']) && isText(x['initials']) &&
    isNullableText(x['pathName']) && isNum(x['level'])
  );
}

function isComment(c: unknown): c is CommunityComment {
  const x = c as Record<string, unknown> | null;
  return (
    !!x && isText(x['id']) && isAuthor(x['author']) && isText(x['text']) && isNum(x['createdAt']) &&
    (x['editedAt'] === null || isNum(x['editedAt'])) && isNullableText(x['parentId']) && isTexts(x['likes'])
  );
}

function isPost(p: unknown): p is CommunityPost {
  const x = p as Record<string, unknown> | null;
  return (
    !!x && isText(x['id']) && isText(x['kind']) && Object.hasOwn(KIND_LABEL, x['kind']) && isAuthor(x['author']) &&
    isNum(x['createdAt']) && (x['editedAt'] === null || isNum(x['editedAt'])) &&
    isText(x['title']) && isText(x['body']) && isTexts(x['tags']) && isNullableText(x['courseId']) &&
    isNullableText(x['courseTitle']) && isSafeLink(x['certificateUrl']) &&
    isNullableText(x['targetDate']) && isTexts(x['likes']) && isTexts(x['congrats']) &&
    isNullableText(x['acceptedCommentId']) && isRating(x['rating']) && Array.isArray(x['comments']) && x['comments'].every(isComment)
  );
}

/** Saved posts; anything malformed is dropped rather than breaking the page. */
export function readSavedPosts(raw: unknown): CommunityPost[] {
  return Array.isArray(raw)
    ? raw.filter(isPost).map((p) => ({ ...p, rating: p.rating ?? null }))
    : [];
}
