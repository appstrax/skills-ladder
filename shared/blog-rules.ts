import {
  BLOG_HTML_MAX,
  BLOG_TEXT_MAX,
  BLOG_TEXT_MIN,
  BLOG_TITLE_MAX,
  BLOG_TITLE_MIN,
  blogText,
  sanitizeBlogHtml,
} from './blog-html';

export const BLOG_MAX_TAGS = 5;
export const BLOG_TAG_MAX = 30;
export const BLOG_COMMENT_MAX = 1000;

export const BLOG_MESSAGES = {
  title: `Give your blog a title of ${BLOG_TITLE_MIN} to ${BLOG_TITLE_MAX} characters.`,
  textShort: `Write at least ${BLOG_TEXT_MIN} characters in the body.`,
  textLong: `Keep the blog to ${BLOG_TEXT_MAX} characters of text or fewer.`,
  htmlLong: 'This blog is too large to save. Shorten it or remove some formatting.',
  tags: `Use up to ${BLOG_MAX_TAGS} labels of ${BLOG_TAG_MAX} characters or fewer.`,
  comment: `Write a comment of 1 to ${BLOG_COMMENT_MAX} characters.`,
  notFound: 'That blog could not be found.',
  commentNotFound: 'That comment could not be found.',
  badParent: 'You can only reply to a comment on this blog.',
  notYours: 'You can only change your own blogs.',
} as const;

export interface CleanBlog {
  title: string;
  body: string;
  html: string;
  tags: string[];
  level: number;
  pathName: string | null;
}

export type BlogCheck = { ok: true; value: CleanBlog } | { ok: false; errors: Record<string, string> };

/** One label tidied: no leading #, single spaces, first letter capitalised. Empty when nothing is left. */
export function tidyLabel(text: string): string {
  const clean = text.replace(/^[#\s]+/, '').replace(/\s+/g, ' ').trim();
  return clean && clean[0].toUpperCase() + clean.slice(1);
}

/** "#security,  Cloud & DevOps" as separate labels: tidied, one of each, at most BLOG_MAX_TAGS. */
export function cleanTags(tags: unknown): string[] | null {
  if (!Array.isArray(tags) || tags.length > 50) return null;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of tags) {
    if (typeof t !== 'string') return null;
    const label = tidyLabel(t);
    if (!label) continue;
    if (label.length > BLOG_TAG_MAX) return null;
    if (!seen.has(label.toLowerCase())) {
      seen.add(label.toLowerCase());
      out.push(label);
    }
  }
  return out.length > BLOG_MAX_TAGS ? null : out;
}

/** Checks what a writer sent and returns the cleaned blog to store, or what is wrong. */
export function checkBlog(input: unknown): BlogCheck {
  const b = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const errors: Record<string, string> = {};

  const title = typeof b['title'] === 'string' ? b['title'].replace(/\s+/g, ' ').trim() : '';
  if (title.length < BLOG_TITLE_MIN || title.length > BLOG_TITLE_MAX) errors['title'] = BLOG_MESSAGES.title;

  const rawHtml = typeof b['html'] === 'string' ? b['html'] : '';
  // Refuse absurd input before spending time cleaning it.
  const html = rawHtml.length > BLOG_HTML_MAX * 4 ? '' : sanitizeBlogHtml(rawHtml);
  const body = blogText(html);
  if (rawHtml.length > BLOG_HTML_MAX * 4 || html.length > BLOG_HTML_MAX) errors['html'] = BLOG_MESSAGES.htmlLong;
  else if (body.length < BLOG_TEXT_MIN) errors['html'] = BLOG_MESSAGES.textShort;
  else if (body.length > BLOG_TEXT_MAX) errors['html'] = BLOG_MESSAGES.textLong;

  const tags = cleanTags(b['tags'] ?? []);
  if (!tags) errors['tags'] = BLOG_MESSAGES.tags;

  const level = Number.isInteger(b['level']) ? Math.min(Math.max(b['level'] as number, 1), 999) : 1;
  const pathName =
    typeof b['pathName'] === 'string' && b['pathName'].trim() ? b['pathName'].trim().slice(0, 80) : null;

  if (Object.keys(errors).length || !tags) return { ok: false, errors };
  return { ok: true, value: { title, body, html, tags, level, pathName } };
}

export type CommentCheck =
  | { ok: true; value: { text: string; parentId: number | null; level: number; pathName: string | null } }
  | { ok: false; errors: Record<string, string> };

/** Checks what a commenter sent and returns the cleaned comment, or what is wrong. */
export function checkComment(input: unknown): CommentCheck {
  const b = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const text = typeof b['text'] === 'string' ? b['text'].trim() : '';
  if (!text || text.length > BLOG_COMMENT_MAX) return { ok: false, errors: { text: BLOG_MESSAGES.comment } };
  const parent = b['parentId'];
  if (parent !== undefined && parent !== null && !(Number.isSafeInteger(parent) && (parent as number) > 0)) {
    return { ok: false, errors: { parentId: BLOG_MESSAGES.badParent } };
  }
  const level = Number.isInteger(b['level']) ? Math.min(Math.max(b['level'] as number, 1), 999) : 1;
  const pathName =
    typeof b['pathName'] === 'string' && b['pathName'].trim() ? b['pathName'].trim().slice(0, 80) : null;
  return { ok: true, value: { text, parentId: (parent as number | null | undefined) ?? null, level, pathName } };
}
