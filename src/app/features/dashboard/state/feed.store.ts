import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import { pipe, switchMap, tap } from 'rxjs';

import { SessionStore } from '../../../core/state/session.store';
import {
  BestValueRow,
  FeedFilter,
  FeedKindFilter,
  FeedPost,
  ReviewableCourse,
  ReviewDraft,
} from '../models/feed.model';
import { FeedService } from '../services/feed/feed.service';

interface FeedState {
  courses: ReviewableCourse[];
  posts: FeedPost[];
  liked: Record<string, true>;
  filter: FeedFilter;
  kind: FeedKindFilter;
  loaded: boolean;
}

const initialState: FeedState = {
  courses: [],
  posts: [],
  liked: {},
  filter: 'latest',
  kind: 'all',
  loaded: false,
};

/** Team feed state (root-provided so your posts survive navigation). */
export const FeedStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withComputed((store, session = inject(SessionStore)) => {
    const courseById = computed(() => new Map(store.courses().map((c) => [c.id, c] as const)));

    const myPaths = computed(() => [session.path().name, 'FDE Foundation']);

    const visiblePosts = computed(() => {
      const byId = courseById();
      const pathOf = (p: FeedPost) => (p.courseId ? byId.get(p.courseId)?.pathName : p.pathName);
      let list = store.posts();
      if (store.kind() !== 'all') list = list.filter((p) => p.kind === store.kind());
      if (store.filter() === 'path') list = list.filter((p) => myPaths().includes(pathOf(p) ?? ''));

      const likes = (p: FeedPost) => p.likes + (store.liked()[p.id] ? 1 : 0);
      if (store.filter() === 'value') {
        return [...list].sort((a, b) => {
          const ar = a.kind === 'review' ? 1 : 0;
          const br = b.kind === 'review' ? 1 : 0;
          if (ar !== br) return br - ar;
          if (ar)
            return (
              (b.value ?? 0) - (a.value ?? 0) ||
              (b.quality ?? 0) - (a.quality ?? 0) ||
              a.ago - b.ago
            );
          return likes(b) - likes(a) || a.ago - b.ago;
        });
      }
      return [...list].sort((a, b) => a.ago - b.ago);
    });

    const bestValue = computed<BestValueRow[]>(() => {
      // Aggregate seed ratings with reviews posted this session.
      const agg = new Map(
        store
          .courses()
          .map((c) => [c.id, { n: c.reviews, q: c.quality * c.reviews, v: c.value * c.reviews }])
      );
      store
        .posts()
        .filter((p) => p.mine && p.kind === 'review' && p.courseId)
        .forEach((p) => {
          const a = agg.get(p.courseId!)!;
          a.n++;
          a.q += p.quality ?? 0;
          a.v += p.value ?? 0;
        });
      return store
        .courses()
        .map((course) => {
          const a = agg.get(course.id)!;
          return { course, reviews: a.n, value: a.v / a.n, quality: a.q / a.n, rank: 0 };
        })
        .sort((a, b) => b.value - a.value || b.quality - a.quality)
        .slice(0, 5)
        .map((row, i) => ({ ...row, rank: i + 1 }));
    });

    return { courseById, myPaths, visiblePosts, bestValue };
  }),
  withMethods((store, service = inject(FeedService), session = inject(SessionStore)) => ({
    load: rxMethod<void>(
      pipe(
        switchMap(() => service.getFeed()),
        tap(({ courses, posts }) => {
          if (!store.loaded()) patchState(store, { courses, posts, loaded: true });
        })
      )
    ),
    setFilter(filter: FeedFilter): void {
      patchState(store, { filter });
    },
    setKind(kind: FeedKindFilter): void {
      patchState(store, { kind });
    },
    toggleLike(postId: string): void {
      const liked = { ...store.liked() };
      if (liked[postId]) delete liked[postId];
      else liked[postId] = true;
      patchState(store, { liked });
    },
    addComment(postId: string, text: string): void {
      patchState(store, {
        posts: store
          .posts()
          .map((p) =>
            p.id === postId ? { ...p, comments: [...p.comments, { by: 'You', text }] } : p
          ),
      });
      session.earnFeedXp('comment');
    },
    postReview(draft: ReviewDraft): void {
      const post: FeedPost = {
        id: `me-${Date.now()}`,
        kind: 'review',
        by: session.fullName(),
        courseId: draft.courseId,
        quality: draft.quality,
        value: draft.value,
        text: draft.text.trim(),
        ago: 0,
        likes: 0,
        comments: [],
        mine: true,
      };
      patchState(store, { posts: [post, ...store.posts()], filter: 'latest', kind: 'all' });
      session.earnFeedXp('review');
    },
  }))
);
