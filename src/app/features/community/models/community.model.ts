export type PostKind = 'completed' | 'starting' | 'question' | 'discussion' | 'blog' | 'review';
/** The kinds a person writes from the community page. Reviews are posted when a certificate is verified. */
export type ComposedKind = Exclude<PostKind, 'review'>;
export type FeedTab = 'all' | 'achievements' | 'questions' | 'discussions' | 'blogs' | 'reviews';
export type FeedSort = 'newest' | 'top';

/** Who wrote a post or comment, as they were at the time. */
export interface Author {
  id: string;
  name: string;
  initials: string;
  /** Their path when they posted; null if they hadn't chosen one. */
  pathName: string | null;
  level: number;
}

export interface CommunityComment {
  id: string;
  author: Author;
  text: string;
  createdAt: number;
  editedAt: number | null;
  /** Null for a comment on the post. Replies go one level deep, so a reply's parent is never a reply. */
  parentId: string | null;
  /** Ids of the people who liked it. */
  likes: string[];
}

export interface CommunityPost {
  id: string;
  kind: PostKind;
  author: Author;
  createdAt: number;
  editedAt: number | null;
  /** Empty for completed, starting and review posts. */
  title: string;
  body: string;
  tags: string[];
  /** The catalogue course a completed or starting post is about. */
  courseId: string | null;
  /** The course's title when posted, if the catalogue no longer has it. */
  courseTitle: string | null;
  /** A link to the certificate image or page, on completed posts. */
  certificateUrl: string | null;
  /** YYYY-MM-DD, on starting posts. */
  targetDate: string | null;
  likes: string[];
  /** Completed posts only. */
  congrats: string[];
  comments: CommunityComment[];
  /** Questions only: the answer the author accepted. */
  acceptedCommentId: string | null;
  /** Reviews only: 1 to 5 stars. */
  rating: number | null;
  /** Blogs only: the written post as cleaned HTML. `body` holds its plain text. */
  html?: string | null;
}

/** A course review, handed over once the learner's certificate has been verified. */
export interface ReviewInput {
  author: Author;
  courseId: string;
  rating: number;
  text: string;
  certificateUrl?: string | null;
}

/** What the composer collects. Tags are typed as one string and parsed on save. */
export interface PostDraft {
  kind: ComposedKind;
  title: string;
  body: string;
  tags: string;
  courseId: string | null;
  certificateUrl: string;
  targetDate: string;
}
