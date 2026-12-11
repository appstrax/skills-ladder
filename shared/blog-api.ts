/** What the blog endpoints (/api/blogs) send and accept. */

export interface BlogAuthor {
  id: number;
  name: string;
  initials: string;
  /** Their career path when they wrote it; null if they had none. */
  pathName: string | null;
  level: number;
}

export interface BlogComment {
  id: number;
  author: BlogAuthor;
  text: string;
  createdAt: string;
  editedAt: string | null;
  /** Null for a comment on the blog. Replies go one level deep. */
  parentId: number | null;
  /** Ids of the people who liked it. */
  likes: number[];
}

export interface Blog {
  id: number;
  author: BlogAuthor;
  title: string;
  /** The blog's plain text, for the feed. */
  body: string;
  /** The blog as cleaned HTML. Null in the list (to keep it light): fetch the one blog for it. */
  html: string | null;
  tags: string[];
  createdAt: string;
  editedAt: string | null;
  /** Ids of the people who upvoted it. */
  likes: number[];
  comments: BlogComment[];
}

/** What the writer sends. The level and path only label the post. */
export interface BlogInput {
  title: string;
  html: string;
  tags: string[];
  level?: number;
  pathName?: string | null;
}

/** What a commenter sends. The level and path only label the comment. */
export interface BlogCommentInput {
  text: string;
  parentId?: number | null;
  level?: number;
  pathName?: string | null;
}
