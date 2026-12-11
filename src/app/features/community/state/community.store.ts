import { computed, effect, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withHooks, withMethods, withState } from '@ngrx/signals';

import type { Blog, BlogInput } from '@shared/blog-api';

import { ApiError } from '../../../core/services/api-client';
import { ToastService } from '../../../shared/components/toast/toast.service';
import { CourseCatalogueService } from '../../../core/services/course-catalogue.service';
import { AuthStore } from '../../../core/state/auth.store';
import { SessionStore } from '../../../core/state/session.store';
import { BlogsApi } from '../services/blogs-api.service';
import { fromBlog, fromComment, ids } from './blog.mapper';
import {
  Author,
  CommunityComment,
  CommunityPost,
  FeedSort,
  FeedTab,
  PostDraft,
  ReviewInput,
} from '../models/community.model';
import {
  applyFeed,
  COMMENT_MAX,
  draftError,
  isHttpUrl,
  labelKey,
  parseTags,
  readSavedPosts,
  REVIEW_MAX,
  tabCounts,
  tagCounts,
  textError,
} from '../utils/community.util';

const STORAGE_KEY = 'skills-ladder.community';

interface CommunityState {
  posts: CommunityPost[];
  tab: FeedTab;
  sort: FeedSort;
  tag: string | null;
}

function readSaved(): CommunityPost[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    const posts = readSavedPosts(raw).filter((p) => p.kind !== 'blog');
    // Entries that no longer validate are dropped from the feed; keep a copy so nothing is lost for good.
    if (Array.isArray(raw) && raw.length !== posts.length) {
      localStorage.setItem(`${STORAGE_KEY}.backup`, JSON.stringify(raw));
    }
    return posts;
  } catch {
    return [];
  }
}

const newId = (): string =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;

const toggle = (ids: string[], id: string): string[] =>
  ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];

/**
 * The community feed. Placeholder: posts are kept in this browser's storage until the database
 * exists, so the feed only holds what this browser's user posted. The same methods will call the
 * API later; who may edit or delete what is decided here so the page never has to.
 */
export const CommunityStore = signalStore(
  { providedIn: 'root' },
  withState<CommunityState>(() => ({ posts: readSaved(), tab: 'all', sort: 'newest', tag: null })),
  withComputed((store, session = inject(SessionStore), auth = inject(AuthStore)) => {
    const meId = computed(() => String(auth.user()?.id ?? 'local'));
    return {
      meId,
      /** Writing needs a signed-in user; the page is behind the auth guard, this keeps the store honest. */
      signedIn: computed(() => !!auth.user()),
      /** Who the current user is, as stamped on what they write. */
      me: computed<Author>(() => ({
        id: meId(),
        name: session.fullName(),
        initials: session.user().initials,
        pathName: session.myPathId() ? session.path().name : null,
        level: session.user().level,
      })),
      isAdmin: session.isAdmin,
      visible: computed(() => applyFeed(store.posts(), store.tab(), store.tag(), store.sort())),
      tagCounts: computed(() => tagCounts(store.posts())),
      tabCounts: computed(() => tabCounts(store.posts(), store.tag())),
      myPostCount: computed(() => store.posts().filter((p) => p.author.id === meId()).length),
    };
  }),
  withMethods((store, catalogue = inject(CourseCatalogueService), blogsApi = inject(BlogsApi), toast = inject(ToastService)) => {
    const patchPost = (postId: string, change: (p: CommunityPost) => CommunityPost): void =>
      patchState(store, {
        posts: store.posts().map((p) => (p.id === postId ? change(p) : p)),
      });
    const findPost = (postId: string) => store.posts().find((p) => p.id === postId);
    const isMine = (author: Author) => store.signedIn() && author.id === store.meId();
    const mineOrAdmin = (author: Author) => isMine(author) || (store.signedIn() && store.isAdmin());

    const keepBlog = (b: Blog): void =>
      patchState(store, {
        posts: [fromBlog(b), ...store.posts().filter((p) => p.id !== String(b.id))],
      });
    // Callers that ask while a fetch is already under way share it, so opening the page does not fetch twice.
    let loading: Promise<void> | null = null;
    // Counts the changes made here. A list asked for before a change would put the old state back over it,
    // so such an answer is dropped, and a fetch that is already under way is not joined after a change.
    let changes = 0;
    let loadingAt = 0;
    const loadBlogs = (): Promise<void> => {
      if (loading && loadingAt === changes) return loading;
      const startedAt = (loadingAt = changes);
      const request: Promise<void> = blogsApi
        .list()
        .then((blogs) => {
          if (startedAt !== changes) return;
          // The server's blogs, with everyone's upvotes and comments, replace the ones shown. A blog
          // that has not changed keeps its object, so the feed does not redraw on every refresh.
          const shown = new Map(store.posts().map((p) => [p.id, p]));
          const next = blogs.map(fromBlog).map((p) => {
            const old = shown.get(p.id);
            // The list leaves out the formatted text: keep what was fetched, if the blog has not been edited since.
            if (old && !p.html && old.editedAt === p.editedAt) p.html = old.html;
            return old && JSON.stringify(old) === JSON.stringify(p) ? old : p;
          });
          const current = store.posts().filter((p) => p.kind === 'blog');
          if (next.length === current.length && next.every((p, i) => p === current[i])) return;
          patchState(store, { posts: [...next, ...store.posts().filter((p) => p.kind !== 'blog')] });
        })
        .catch(() => {
          // Offline or signed out: the feed keeps what it shows.
        })
        .finally(() => {
          if (loading === request) loading = null;
        });
      return (loading = request);
    };
    /** Fetches one blog's formatted text (the feed has only the plain text) and keeps it with the post. */
    const loadBlogHtml = async (postId: string): Promise<void> => {
      try {
        const blog = await blogsApi.get(Number(postId));
        patchState(store, {
          posts: store.posts().map((p) => (p.id === postId ? { ...p, html: blog.html, editedAt: blog.editedAt ? Date.parse(blog.editedAt) : null } : p)),
        });
      } catch {
        // The plain text is shown instead.
      }
    };
    /** A change to a blog's upvotes or comments did not save: say so and show what the server has. */
    const unsaved = (): void => {
      toast.show('That could not be saved. Please try again.');
      void loadBlogs();
    };
    /** Sends a change to a blog to the server and applies its answer; a failure is reported and the real state reloaded. */
    const syncBlog = <T>(request: Promise<T>, apply: (saved: T) => void = () => undefined): void => {
      changes++;
      request.then(apply).catch(unsaved);
    };
    const reason = (e: unknown): string => (e instanceof ApiError ? e.message : 'Could not save the blog. Try again.');

    return {
      loadBlogHtml,
      setTab(tab: FeedTab): void {
        patchState(store, { tab });
      },
      setSort(sort: FeedSort): void {
        patchState(store, { sort });
      },
      setTag(tag: string | null): void {
        const same = tag !== null && store.tag() !== null && labelKey(store.tag()!) === labelKey(tag);
        patchState(store, { tag: same ? null : tag });
      },
      /** Back to everything: the All tab and no label. */
      clearFilters(): void {
        patchState(store, { tab: 'all', tag: null });
      },
      /** Fetches the blogs from the server and shows them in the feed. */
      loadBlogs,
      /** Publishes a blog. Returns what is wrong, or null once it is saved. */
      async publishBlog(input: BlogInput): Promise<string | null> {
        if (!store.signedIn()) return 'Sign in to write a blog.';
        try {
          keepBlog(await blogsApi.create({ ...input, level: store.me().level, pathName: store.me().pathName }));
          return null;
        } catch (e) {
          return reason(e);
        }
      },
      /** Saves changes to one of the current user's blogs. Returns what is wrong, or null. */
      async updateBlog(id: string, input: BlogInput): Promise<string | null> {
        const post = findPost(id);
        if (!post || !isMine(post.author)) return 'You can only edit your own blogs.';
        try {
          keepBlog(await blogsApi.update(Number(id), input));
          return null;
        } catch (e) {
          return reason(e);
        }
      },
      /** Whether the current user may edit what this author wrote. */
      canEdit(author: Author): boolean {
        return isMine(author);
      },
      /** Whether the current user may delete what this author wrote: their own, or anything for an admin. */
      canDelete(author: Author): boolean {
        return mineOrAdmin(author);
      },

      /** Posts a draft. Returns what is wrong with it, or null once it is posted. */
      createPost(draft: PostDraft): string | null {
        if (!store.signedIn()) return 'Sign in to post.';
        if (draft.kind === 'blog') return 'Blogs are written on the blog page.';
        const error = draftError(draft, (id) => !!catalogue.byId(id));
        if (error) return error;
        const withCourse = draft.kind === 'completed' || draft.kind === 'starting';
        const post: CommunityPost = {
          id: newId(),
          kind: draft.kind,
          author: store.me(),
          createdAt: Date.now(),
          editedAt: null,
          title: withCourse ? '' : draft.title.trim(),
          body: draft.body.trim(),
          tags: parseTags(draft.tags),
          courseId: withCourse ? draft.courseId : null,
          courseTitle: withCourse ? (catalogue.byId(draft.courseId)?.title ?? null) : null,
          certificateUrl: draft.kind === 'completed' && draft.certificateUrl.trim() ? draft.certificateUrl.trim() : null,
          targetDate: draft.kind === 'starting' && draft.targetDate ? draft.targetDate : null,
          likes: [],
          congrats: [],
          comments: [],
          acceptedCommentId: null,
          rating: null,
        };
        patchState(store, { posts: [post, ...store.posts()] });
        return null;
      },
      /**
       * Posts a course review for a learner once their certificate is verified. Reviews are written
       * when the certificate is submitted, not here, and show on the feed under the learner's name.
       * A learner reviews a course once. Returns whether it was posted.
       */
      publishReview(review: ReviewInput): boolean {
        const course = catalogue.byId(review.courseId);
        const text = review.text.trim();
        const rating = Math.round(review.rating);
        if (!course || rating < 1 || rating > 5 || text.length > REVIEW_MAX) return false;
        if (store.posts().some((p) => p.kind === 'review' && p.courseId === course.id && p.author.id === review.author.id)) {
          return false;
        }
        const url = review.certificateUrl?.trim();
        const post: CommunityPost = {
          id: newId(),
          kind: 'review',
          author: review.author,
          createdAt: Date.now(),
          editedAt: null,
          title: '',
          body: text,
          tags: parseTags(catalogue.categoryName(course.categoryId)),
          courseId: course.id,
          courseTitle: course.title,
          certificateUrl: url && isHttpUrl(url) ? url : null,
          targetDate: null,
          likes: [],
          congrats: [],
          comments: [],
          acceptedCommentId: null,
          rating,
        };
        patchState(store, { posts: [post, ...store.posts()] });
        return true;
      },
      /** Changes the text and tags of the current user's own post. Returns what is wrong, or null. */
      editPost(postId: string, change: { title: string; body: string; tags: string }): string | null {
        const post = findPost(postId);
        if (!post || !isMine(post.author)) return 'You can only edit your own posts.';
        if (post.kind === 'review') return 'Reviews cannot be edited here.';
        if (post.kind === 'blog') return 'Blogs are edited on the blog page.';
        const error = textError(post.kind, change.title, change.body);
        if (error) return error;
        const withCourse = post.kind === 'completed' || post.kind === 'starting';
        patchPost(postId, (p) => ({
          ...p,
          title: withCourse ? '' : change.title.trim(),
          body: change.body.trim(),
          tags: parseTags(change.tags),
          editedAt: Date.now(),
        }));
        return null;
      },
      deletePost(postId: string): boolean {
        const post = findPost(postId);
        if (!post || !mineOrAdmin(post.author)) return false;
        patchState(store, { posts: store.posts().filter((p) => p.id !== postId) });
        if (post.kind === 'blog') {
          changes++;
          // Gone from the screen at once; if the server refuses, the blog comes back.
          void blogsApi.remove(Number(post.id)).catch(() => loadBlogs());
        }
        return true;
      },
      toggleLike(postId: string): void {
        const post = findPost(postId);
        if (!store.signedIn() || !post) return;
        const on = !post.likes.includes(store.meId());
        patchPost(postId, (p) => ({ ...p, likes: toggle(p.likes, store.meId()) }));
        if (post.kind === 'blog') {
          // Shown at once, then confirmed with everyone's upvotes from the server.
          syncBlog(blogsApi.like(Number(postId), on), (likes) => patchPost(postId, (p) => ({ ...p, likes: ids(likes) })));
        }
      },
      /** The "Congratulate" reaction, on completed posts only. */
      toggleCongrats(postId: string): void {
        if (!store.signedIn()) return;
        patchPost(postId, (p) =>
          p.kind === 'completed' ? { ...p, congrats: toggle(p.congrats, store.meId()) } : p
        );
      },

      /** Comments on a post, or replies to one of its comments (one level deep). Returns whether it was added. */
      addComment(postId: string, text: string, parentId: string | null = null): boolean {
        const trimmed = text.trim();
        const post = findPost(postId);
        if (!store.signedIn() || !post || !trimmed || trimmed.length > COMMENT_MAX) return false;
        if (parentId && !post.comments.some((c) => c.id === parentId && c.parentId === null)) return false;
        const comment: CommunityComment = {
          id: newId(),
          author: store.me(),
          text: trimmed,
          createdAt: Date.now(),
          editedAt: null,
          parentId,
          likes: [],
        };
        if (post.kind === 'blog') {
          syncBlog(
            blogsApi.addComment(Number(postId), {
              text: trimmed,
              parentId: parentId ? Number(parentId) : null,
              level: store.me().level,
              pathName: store.me().pathName,
            }),
            (saved) =>
              patchPost(postId, (p) => {
                const added = fromComment(saved);
                // A refresh that landed first may already have it.
                return p.comments.some((c) => c.id === added.id) ? p : { ...p, comments: [...p.comments, added] };
              })
          );
          return true;
        }
        patchPost(postId, (p) => ({ ...p, comments: [...p.comments, comment] }));
        return true;
      },
      editComment(postId: string, commentId: string, text: string): boolean {
        const trimmed = text.trim();
        const comment = findPost(postId)?.comments.find((c) => c.id === commentId);
        if (!comment || !isMine(comment.author) || !trimmed || trimmed.length > COMMENT_MAX) {
          return false;
        }
        patchPost(postId, (p) => ({
          ...p,
          comments: p.comments.map((c) =>
            c.id === commentId ? { ...c, text: trimmed, editedAt: Date.now() } : c
          ),
        }));
        if (findPost(postId)?.kind === 'blog') {
          syncBlog(blogsApi.editComment(Number(postId), Number(commentId), trimmed), (saved) =>
            patchPost(postId, (p) => ({ ...p, comments: p.comments.map((c) => (c.id === commentId ? fromComment(saved) : c)) }))
          );
        }
        return true;
      },
      /** Deletes a comment and the replies under it. */
      deleteComment(postId: string, commentId: string): boolean {
        const comment = findPost(postId)?.comments.find((c) => c.id === commentId);
        if (!comment || !mineOrAdmin(comment.author)) return false;
        patchPost(postId, (p) => {
          const comments = p.comments.filter((c) => c.id !== commentId && c.parentId !== commentId);
          const accepted = comments.some((c) => c.id === p.acceptedCommentId);
          return { ...p, comments, acceptedCommentId: accepted ? p.acceptedCommentId : null };
        });
        if (findPost(postId)?.kind === 'blog') {
          syncBlog(blogsApi.removeComment(Number(postId), Number(commentId)));
        }
        return true;
      },
      toggleCommentLike(postId: string, commentId: string): void {
        const post = findPost(postId);
        const comment = post?.comments.find((c) => c.id === commentId);
        if (!store.signedIn() || !post || !comment) return;
        const on = !comment.likes.includes(store.meId());
        patchPost(postId, (p) => ({
          ...p,
          comments: p.comments.map((c) =>
            c.id === commentId ? { ...c, likes: toggle(c.likes, store.meId()) } : c
          ),
        }));
        if (post.kind === 'blog') {
          syncBlog(blogsApi.likeComment(Number(postId), Number(commentId), on), (likes) =>
            patchPost(postId, (p) => ({
              ...p,
              comments: p.comments.map((c) => (c.id === commentId ? { ...c, likes: ids(likes) } : c)),
            }))
          );
        }
      },
      /** The asker accepts one answer on their question; accepting it again clears it. */
      acceptAnswer(postId: string, commentId: string): boolean {
        const post = findPost(postId);
        if (!post || post.kind !== 'question' || !isMine(post.author)) return false;
        if (!post.comments.some((c) => c.id === commentId)) return false;
        patchPost(postId, (p) => ({
          ...p,
          acceptedCommentId: p.acceptedCommentId === commentId ? null : commentId,
        }));
        return true;
      },
    };
  }),
  withHooks({
    onInit(store) {
      // Another tab changed the feed: show what it saved instead of overwriting it later.
      window.addEventListener('storage', (e) => {
        if (e.key === STORAGE_KEY) patchState(store, { posts: [...store.posts().filter((p) => p.kind === 'blog'), ...readSaved()] });
      });
      effect(() => {
        if (store.signedIn()) void store.loadBlogs();
      });
      effect(() => {
        try {
          // Blogs live in the database; only the other posts are kept in this browser.
          localStorage.setItem(STORAGE_KEY, JSON.stringify(store.posts().filter((p) => p.kind !== 'blog')));
        } catch {
          // Storage full or blocked: the feed still works for this visit.
        }
      });
    },
  })
);
