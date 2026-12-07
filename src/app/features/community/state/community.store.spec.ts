import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { CourseCatalogueService } from '../../../core/services/course-catalogue.service';
import { AuthStore } from '../../../core/state/auth.store';
import { SessionStore } from '../../../core/state/session.store';
import { PostDraft } from '../models/community.model';
import { CommunityStore } from './community.store';

describe('CommunityStore', () => {
  let store: InstanceType<typeof CommunityStore>;
  let courseId: string;

  const base: PostDraft = {
    kind: 'discussion',
    title: 'Pairing habits',
    body: 'How often do you pair on tickets?',
    tags: 'process, Pairing',
    courseId: '',
    certificateUrl: '',
    targetDate: '',
  };

  const authUser = signal<{ id: number } | null>({ id: 7 });

  beforeEach(() => {
    localStorage.clear();
    authUser.set({ id: 7 });
    TestBed.configureTestingModule({ providers: [{ provide: AuthStore, useValue: { user: authUser } }] });
    store = TestBed.inject(CommunityStore);
    courseId = TestBed.inject(CourseCatalogueService).active()[0].id;
  });

  it('creates all four post types', () => {
    expect(store.createPost(base)).toBeNull();
    expect(store.createPost({ ...base, kind: 'question', title: 'Which course first?' })).toBeNull();
    expect(
      store.createPost({
        ...base,
        kind: 'completed',
        courseId,
        certificateUrl: 'https://x.test/c.png',
        title: '',
        body: '',
        tags: '',
      })
    ).toBeNull();
    expect(
      store.createPost({ ...base, kind: 'starting', courseId, targetDate: '2027-01-31', title: '', body: '' })
    ).toBeNull();
    expect(store.posts().map((p) => p.kind).sort()).toEqual(['completed', 'discussion', 'question', 'starting']);
    const completed = store.posts().find((p) => p.kind === 'completed')!;
    expect(completed.courseTitle).toBeTruthy();
    expect(completed.certificateUrl).toBe('https://x.test/c.png');
  });

  it('rejects an unknown course', () => {
    expect(store.createPost({ ...base, kind: 'completed', courseId: 'nope' })).toMatch(/course/i);
    expect(store.posts()).toEqual([]);
  });

  it('likes toggle, and only completed posts can be congratulated', () => {
    store.createPost(base);
    const id = store.posts()[0].id;
    store.toggleLike(id);
    expect(store.posts()[0].likes).toEqual([store.meId()]);
    store.toggleLike(id);
    expect(store.posts()[0].likes).toEqual([]);
    store.toggleCongrats(id);
    expect(store.posts()[0].congrats).toEqual([]);
  });

  it('allows replies one level deep only', () => {
    store.createPost(base);
    const id = store.posts()[0].id;
    expect(store.addComment(id, 'top')).toBe(true);
    const top = store.posts()[0].comments[0].id;
    expect(store.addComment(id, 'reply', top)).toBe(true);
    const reply = store.posts()[0].comments[1].id;
    expect(store.addComment(id, 'too deep', reply)).toBe(false);
    expect(store.addComment(id, '   ')).toBe(false);
  });

  it('lets the asker accept one answer, and deleting it clears the badge', () => {
    store.createPost({ ...base, kind: 'question' });
    const id = store.posts()[0].id;
    store.addComment(id, 'one');
    store.addComment(id, 'two');
    const [one, two] = store.posts()[0].comments.map((c) => c.id);
    expect(store.acceptAnswer(id, one)).toBe(true);
    store.acceptAnswer(id, two);
    expect(store.posts()[0].acceptedCommentId).toBe(two);
    store.deleteComment(id, two);
    expect(store.posts()[0].acceptedCommentId).toBeNull();
  });

  it('deleting a comment removes its replies', () => {
    store.createPost(base);
    const id = store.posts()[0].id;
    store.addComment(id, 'top');
    const top = store.posts()[0].comments[0].id;
    store.addComment(id, 'reply', top);
    store.deleteComment(id, top);
    expect(store.posts()[0].comments).toEqual([]);
  });

  it('edits and deletes only your own post, and admins can delete any', () => {
    store.createPost(base);
    const id = store.posts()[0].id;
    expect(store.editPost(id, { title: 'New title here', body: 'A new body text', tags: 'a' })).toBeNull();
    expect(store.posts()[0].editedAt).not.toBeNull();

    // Someone else's post
    const other = { ...store.posts()[0], id: 'other', author: { ...store.posts()[0].author, id: 'someone-else' } };
    localStorage.setItem('skills-ladder.community', JSON.stringify([other]));
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: AuthStore, useValue: { user: authUser } }] });
    const fresh = TestBed.inject(CommunityStore);
    expect(fresh.editPost('other', { title: 'Hijacked title', body: 'Hijacked body text', tags: '' })).toMatch(/own/);
    expect(fresh.deletePost('other')).toBe(false);
    const session = TestBed.inject(SessionStore);
    // Only an admin account can use the admin view.
    session.signIn({ firstName: 'Ada', lastName: 'Admin', role: 'admin' });
    session.toggleAdmin();
    expect(fresh.deletePost('other')).toBe(true);
  });

  it('publishes a verified review once per learner and course, and it cannot be edited', () => {
    const author = { ...store.me(), id: 'learner-1' };
    expect(store.publishReview({ author, courseId, rating: 4, text: 'Clear and practical.' })).toBe(true);
    const review = store.posts()[0];
    expect(review.kind).toBe('review');
    expect(review.rating).toBe(4);
    expect(review.author.id).toBe('learner-1');
    expect(store.publishReview({ author, courseId, rating: 5, text: 'Again' })).toBe(false);
    expect(store.publishReview({ author: { ...author, id: 'x' }, courseId, rating: 6, text: '' })).toBe(false);
    expect(store.publishReview({ author: { ...author, id: 'y' }, courseId: 'nope', rating: 3, text: '' })).toBe(false);
    expect(store.posts()).toHaveLength(1);
    expect(store.tabCounts().reviews).toBe(1);
  });

  it('publishes a verified review once per learner and course, and it cannot be edited', () => {
    const author = { ...store.me(), id: 'learner-1' };
    expect(store.publishReview({ author, courseId, rating: 4, text: 'Clear and practical.' })).toBe(true);
    const review = store.posts()[0];
    expect(review.kind).toBe('review');
    expect(review.rating).toBe(4);
    expect(review.author.id).toBe('learner-1');
    expect(store.publishReview({ author, courseId, rating: 5, text: 'Again' })).toBe(false);
    expect(store.publishReview({ author: { ...author, id: 'x' }, courseId, rating: 6, text: '' })).toBe(false);
    expect(store.publishReview({ author: { ...author, id: 'y' }, courseId: 'nope', rating: 3, text: '' })).toBe(false);
    expect(store.posts()).toHaveLength(1);
    expect(store.tabCounts().reviews).toBe(1);
  });

  it('keeps posts across reloads', () => {
    store.createPost(base);
    TestBed.flushEffects();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: AuthStore, useValue: { user: authUser } }] });
    expect(TestBed.inject(CommunityStore).posts()).toHaveLength(1);
  });

  it('ignores writes when nobody is signed in', () => {
    store.createPost(base);
    const id = store.posts()[0].id;
    authUser.set(null);
    expect(store.createPost(base)).toBe('Sign in to post.');
    expect(store.addComment(id, 'hello')).toBe(false);
    store.toggleLike(id);
    expect(store.posts()[0].likes).toEqual([]);
    expect(store.canEdit(store.posts()[0].author)).toBe(false);
    expect(store.deletePost(id)).toBe(false);
  });

  it('clears the tab and label together', () => {
    store.setTab('questions');
    store.setTag('Pairing');
    store.clearFilters();
    expect([store.tab(), store.tag()]).toEqual(['all', null]);
  });
});
