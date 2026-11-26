/** An external course colleagues can review (price, provider, ratings). */
export interface ReviewableCourse {
  id: string;
  title: string;
  provider: string;
  /** Rand; 0 = free */
  price: number;
  weight: number;
  pathName: string;
  /** Seed aggregate ratings before this session's reviews. */
  quality: number;
  value: number;
  reviews: number;
}

export type FeedPostKind = 'review' | 'discussion' | 'milestone';
export type FeedFilter = 'latest' | 'path' | 'value';
export type FeedKindFilter = 'all' | 'review' | 'discussion';

export interface FeedComment {
  by: string;
  text: string;
}

export interface FeedPost {
  id: string;
  kind: FeedPostKind;
  by: string;
  /** Minutes ago (placeholder for a timestamp). */
  ago: number;
  likes: number;
  comments: FeedComment[];
  text?: string;
  title?: string;
  sub?: string;
  pathName?: string;
  courseId?: string;
  quality?: number;
  value?: number;
  mine?: boolean;
}

/** View model for the best-value sidebar list. */
export interface BestValueRow {
  rank: number;
  course: ReviewableCourse;
  reviews: number;
  value: number;
  quality: number;
}

export interface ReviewDraft {
  courseId: string;
  quality: number;
  value: number;
  text: string;
}
