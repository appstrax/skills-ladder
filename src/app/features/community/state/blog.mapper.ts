import type { Blog, BlogComment } from '@shared/blog-api';

import { CommunityComment, CommunityPost } from '../models/community.model';

/** The ids this feed uses are strings; the database's are numbers. */
export const ids = (list: number[]): string[] => list.map(String);

const toAuthor = (a: Blog['author']) => ({ ...a, id: String(a.id) });
const time = (iso: string | null): number | null => (iso ? Date.parse(iso) : null);

export function fromComment(c: BlogComment): CommunityComment {
  return {
    id: String(c.id),
    author: toAuthor(c.author),
    text: c.text,
    createdAt: Date.parse(c.createdAt),
    editedAt: time(c.editedAt),
    parentId: c.parentId === null ? null : String(c.parentId),
    likes: ids(c.likes),
  };
}

/** A blog from the server as a feed post, with its upvotes and comments. */
export function fromBlog(b: Blog): CommunityPost {
  return {
    id: String(b.id),
    kind: 'blog',
    author: toAuthor(b.author),
    createdAt: Date.parse(b.createdAt),
    editedAt: time(b.editedAt),
    title: b.title,
    body: b.body,
    tags: b.tags,
    courseId: null,
    courseTitle: null,
    certificateUrl: null,
    targetDate: null,
    likes: ids(b.likes),
    congrats: [],
    comments: b.comments.map(fromComment),
    acceptedCommentId: null,
    rating: null,
    html: b.html,
  };
}
