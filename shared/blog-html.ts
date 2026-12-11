/**
 * Blog posts are written in a rich-text editor and stored as HTML. The same configuration cleans that
 * HTML in the browser (before saving and before showing) and on the server (before storing), so a post
 * can only ever contain the small set of tags below. `sanitize-html` parses the markup with a real HTML
 * parser and rebuilds it from the allowlist, so anything it does not know is dropped.
 *
 * No images or video for now: pictures and embeds are not part of a blog yet.
 */

import sanitizeHtml from 'sanitize-html';

export const BLOG_TITLE_MIN = 5;
export const BLOG_TITLE_MAX = 120;
/** The most readable text a blog may hold. */
export const BLOG_TEXT_MAX = 10000;
export const BLOG_TEXT_MIN = 10;
/** The most HTML a blog may hold: its text plus the tags around it. */
export const BLOG_HTML_MAX = 60000;

/** The sizes the editor's "Size" menu can apply, as classes. */
export const SIZE_CLASSES = ['fs-small', 'fs-large', 'fs-huge'] as const;
/** Line spacing, set per paragraph, heading or list item. Normal spacing has no class. */
export const SPACING_CLASSES = ['ls-tight', 'ls-relaxed', 'ls-loose'] as const;
const SPACED = ['p', 'h2', 'h3', 'h4', 'li', 'blockquote', 'pre'];
const ALLOWED_TAGS = ['p', 'br', 'h2', 'h3', 'h4', 'strong', 'em', 'u', 's', 'ul', 'ol', 'li', 'blockquote', 'pre', 'code', 'a', 'span', 'hr'];
/** Dropped together with everything inside them (the parser keeps the text of other unknown tags). */
const DROP_WITH_CONTENT = [
  'script', 'style', 'iframe', 'object', 'embed', 'noscript', 'template', 'textarea', 'select', 'option',
  'svg', 'math', 'head', 'title', 'video', 'audio', 'canvas', 'form',
];
/** `<font size="N">` from the browser's size command, as our size classes. */
const FONT_SIZE: Record<string, string> = { '1': 'fs-small', '2': 'fs-small', '4': 'fs-large', '5': 'fs-large', '6': 'fs-huge', '7': 'fs-huge' };

export const isSafeLink = (href: string): boolean =>
  /^(https?:\/\/[^\s]+|mailto:[^\s]+)$/i.test(href.replace(/[\u0000-\u001f\u007f]/g, '').trim());

const OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: ALLOWED_TAGS,
  allowedAttributes: {
    a: ['href', 'target', 'rel'],
    span: ['class'],
    ...Object.fromEntries(SPACED.map((tag) => [tag, ['class']])),
  },
  allowedClasses: {
    span: [...SIZE_CLASSES],
    ...Object.fromEntries(SPACED.map((tag) => [tag, [...SPACING_CLASSES]])),
  },
  allowedSchemes: ['http', 'https', 'mailto'],
  nonTextTags: DROP_WITH_CONTENT,
  transformTags: {
    // The tag names the browser's editor writes, mapped to the ones we keep.
    b: 'strong',
    i: 'em',
    strike: 's',
    del: 's',
    h1: 'h2',
    h5: 'h4',
    h6: 'h4',
    div: 'p',
    font: (_tag, attribs): sanitizeHtml.Tag => {
      const cls = FONT_SIZE[attribs['size'] ?? ''];
      const out: sanitizeHtml.Attributes = cls ? { class: cls } : {};
      return { tagName: 'span', attribs: out };
    },
    a: (_tag, attribs): sanitizeHtml.Tag => {
      const href = (attribs['href'] ?? '').trim();
      // An unsafe link keeps its text but loses the link: an unknown tag is discarded, its text stays.
      if (!isSafeLink(href)) return { tagName: 'x-unlink', attribs: {} };
      return { tagName: 'a', attribs: { href, target: '_blank', rel: 'noopener noreferrer nofollow' } };
    },
  },
};

/** Returns `html` reduced to the allowed tags and attributes. Empty input gives an empty string. */
export function sanitizeBlogHtml(html: string): string {
  return html ? sanitizeHtml(html, OPTIONS) : '';
}

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const ENTITY = /&(#\d+|#x[0-9a-f]+|[a-z][a-z0-9]*);/gi;

function decode(text: string): string {
  return text.replace(ENTITY, (whole, name: string) => {
    if (name[0] === '#') {
      const code = name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : ' ';
    }
    return NAMED[name.toLowerCase()] ?? whole;
  });
}

/** The readable text of some blog HTML, with a space between blocks. */
export function blogText(html: string): string {
  const clean = sanitizeBlogHtml(html)
    .replace(/<\/(p|h2|h3|h4|li|blockquote|pre|ul|ol)>|<br ?\/?>|<hr ?\/?>/g, ' ')
    .replace(/<[^>]*>/g, '');
  return decode(clean).replace(/\s+/g, ' ').trim();
}

/** A short plain-text summary for the feed. */
export function blogExcerpt(html: string, max = 280): string {
  const text = blogText(html);
  return text.length > max ? `${text.slice(0, max).trimEnd()}…` : text;
}

/** A blog saved as plain text only, as paragraphs. */
export function bodyToHtml(body: string): string {
  return body
    .split(/\n{2,}/)
    .map((t) => `<p>${t.replace(/[<>&]/g, '')}</p>`)
    .join('');
}
