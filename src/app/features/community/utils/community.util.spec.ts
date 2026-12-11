import { CommunityPost, PostDraft } from '../models/community.model';
import {
  applyFeed,
  BLOG_MAX,
  BODY_MAX,
  textError,
  draftError,
  isImageUrl,
  parseTags,
  readSavedPosts,
  tabCounts,
  matchLabels,
  tagCounts,
} from './community.util';

const author = { id: '1', name: 'Ada Lovelace', initials: 'AL', pathName: null, level: 2 };

function post(over: Partial<CommunityPost>): CommunityPost {
  return {
    id: 'p',
    kind: 'discussion',
    author,
    createdAt: 1000,
    editedAt: null,
    title: 'A title',
    body: 'Some body text',
    tags: [],
    courseId: null,
    courseTitle: null,
    certificateUrl: null,
    targetDate: null,
    likes: [],
    congrats: [],
    comments: [],
    acceptedCommentId: null,
    rating: null,
    ...over,
  };
}

const draft = (over: Partial<PostDraft>): PostDraft => ({
  kind: 'discussion',
  title: 'A fine title',
  body: 'A body that is long enough',
  tags: '',
  courseId: '',
  certificateUrl: '',
  targetDate: '',
  ...over,
});

describe('community util', () => {
  it('parses labels: tidy, capitalised, one of each, capped', () => {
    expect(parseTags('angular, #Testing, Angular,  ')).toEqual(['Angular', 'Testing']);
    expect(parseTags('cyber   security,\nCloud & DevOps')).toEqual(['Cyber security', 'Cloud & DevOps']);
    expect(parseTags('a,b,c,d,e,f,g')).toHaveLength(5);
  });

  it('recognises image links', () => {
    expect(isImageUrl('https://x.test/cert.PNG')).toBe(true);
    expect(isImageUrl('https://x.test/cert')).toBe(false);
    expect(isImageUrl('javascript:alert(1).png')).toBe(false);
  });

  it('validates drafts per type', () => {
    expect(draftError(draft({}), () => true)).toBeNull();
    expect(draftError(draft({ title: '' }), () => true)).toBeTruthy();
    expect(draftError(draft({ kind: 'completed', body: '' }), () => true)).toMatch(/course/i);
    expect(draftError(draft({ kind: 'completed', body: '', courseId: 'c' }), () => false)).toMatch(/course/i);
    expect(draftError(draft({ kind: 'completed', body: '', courseId: 'c' }), () => true)).toBeNull();
    expect(
      draftError(
        draft({ kind: 'completed', body: '', courseId: 'c', certificateUrl: 'javascript:alert(1)' }),
        () => true
      )
    ).toMatch(/http/);
  });

  it('filters by tab and tag, and sorts newest or top', () => {
    const posts = [
      post({ id: 'a', kind: 'question', createdAt: 1, tags: ['x'], likes: ['1', '2'] }),
      post({ id: 'b', kind: 'completed', createdAt: 3, title: '', congrats: ['1'] }),
      post({ id: 'c', kind: 'discussion', createdAt: 2, tags: ['x'] }),
    ];
    expect(applyFeed(posts, 'all', null, 'newest').map((p) => p.id)).toEqual(['b', 'c', 'a']);
    expect(applyFeed(posts, 'all', null, 'top').map((p) => p.id)).toEqual(['a', 'b', 'c']);
    expect(applyFeed(posts, 'questions', null, 'newest').map((p) => p.id)).toEqual(['a']);
    expect(applyFeed(posts, 'achievements', null, 'newest').map((p) => p.id)).toEqual(['b']);
    expect(applyFeed(posts, 'all', 'x', 'newest').map((p) => p.id)).toEqual(['c', 'a']);
    expect(tagCounts(posts)).toEqual([{ tag: 'x', count: 2 }]);
    expect(applyFeed(posts, 'all', 'X', 'newest').map((p) => p.id)).toEqual(['c', 'a']);
    expect(tabCounts(posts)).toEqual({ all: 3, achievements: 1, questions: 1, discussions: 1, blogs: 0, reviews: 0 });
  });

  it('drops malformed saved posts', () => {
    expect(readSavedPosts([post({ id: 'ok' }), { id: 'bad' }, null])).toHaveLength(1);
    expect(readSavedPosts('nope')).toEqual([]);
  });

  it('rejects tampered saved posts', () => {
    expect(readSavedPosts([post({ kind: 'constructor' as never })])).toEqual([]);
    expect(readSavedPosts([post({ certificateUrl: 'javascript:alert(1)' })])).toEqual([]);
    expect(readSavedPosts([post({ rating: 9 })])).toEqual([]);
  });

  it('counts tabs within the active label', () => {
    const posts = [post({ id: 'a', kind: 'question', tags: ['x'] }), post({ id: 'b', kind: 'question', tags: ['y'] })];
    expect(tabCounts(posts, 'X')).toMatchObject({ all: 1, questions: 1 });
  });
});

describe('blog posts', () => {
  it('allow a longer body than a discussion', () => {
    const long = 'x'.repeat(BODY_MAX + 1);
    expect(textError('discussion', 'A good title', long)).toMatch(/body/);
    expect(textError('blog', 'A good title', long)).toBeNull();
    expect(textError('blog', 'A good title', 'x'.repeat(BLOG_MAX + 1))).toMatch(/body/);
  });

  it('need a title', () => {
    expect(textError('blog', '', 'A body that is long enough')).toMatch(/title/);
  });

  it('get their own tab', () => {
    const posts = [post({ id: 'a', kind: 'blog' }), post({ id: 'b', kind: 'discussion' })];
    expect(tabCounts(posts)).toMatchObject({ all: 2, blogs: 1, discussions: 1 });
  });
});

describe('matchLabels', () => {
  const labels = [
    { tag: 'Cloud & DevOps' },
    { tag: 'Tips' },
    { tag: 'Security' },
    { tag: 'General' },
    { tag: 'Design' },
  ];

  it('lists only the first three (the most used) for an empty search', () => {
    expect(matchLabels(labels, '  ')).toEqual(labels.slice(0, 3));
  });

  it('searches every label, not just the top ones, ignoring case and a leading #', () => {
    expect(matchLabels(labels, '#DES')).toEqual([{ tag: 'Design' }]);
  });

  it('keeps the label being filtered on, wherever it ranks', () => {
    expect(matchLabels(labels, '', 'design')).toEqual([...labels.slice(0, 3), { tag: 'Design' }]);
    expect(matchLabels(labels, 'sec', 'tips')).toEqual([{ tag: 'Tips' }, { tag: 'Security' }]);
  });
});
