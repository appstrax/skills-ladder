import { TestBed } from '@angular/core/testing';

import { DEFAULT_PATH_ID } from '../data/career-paths.data';
import { COMPANY_COURSES } from '../data/company-courses.data';
import { CareerPathsService } from '../services/career-paths.service';
import { SessionStore } from './session.store';
import { finishVerified, snapshotOf } from './session.store.testing';

describe('SessionStore completion celebrations', () => {
  let store: InstanceType<typeof SessionStore>;

  /** A course the seed leaves unfinished, so finishing it is the learner's own work. */
  function unfinishedCourse() {
    const path = TestBed.inject(CareerPathsService).byId(DEFAULT_PATH_ID)!;
    return path.rungs.flatMap((r) => r.courses).find((c) => !store.courseRecords()[c.id])!;
  }

  beforeEach(() => {
    store = TestBed.inject(SessionStore);
    store.skipCompanyOnboarding();
    store.choosePath(DEFAULT_PATH_ID);
  });

  it('does not celebrate placeholder progress from choosing a path', () => {
    expect(Object.values(store.courseRecords()).some((r) => r.progress >= 100)).toBe(true);
    expect(store.pendingCelebrations()).toEqual([]);
  });

  it('queues a course the learner finishes, once', () => {
    const course = unfinishedCourse();
    finishVerified(store, course);
    finishVerified(store, course);
    expect(store.pendingCelebrations()).toEqual([course.id]);
  });

  it('forgets a course once it has been celebrated', () => {
    const course = unfinishedCourse();
    finishVerified(store, course);
    store.markCelebrated(course.id);
    expect(store.pendingCelebrations()).toEqual([]);
  });

  it('saves the queue so a reload still celebrates', () => {
    const course = unfinishedCourse();
    finishVerified(store, course);
    TestBed.tick();
    const saved = JSON.parse(localStorage.getItem('skills-ladder.session')!);
    expect(saved.pendingCelebrations).toEqual([course.id]);
  });

  it('clears the queue on log out', () => {
    finishVerified(store, unfinishedCourse());
    store.logOut();
    expect(store.pendingCelebrations()).toEqual([]);
  });

  describe('rungs', () => {
    /** A rung the seed leaves with at least `min` unfinished courses, and those courses. */
    function openRung(min: number) {
      const path = TestBed.inject(CareerPathsService).byId(DEFAULT_PATH_ID)!;
      const ri = path.rungs.findIndex(
        (r) => r.courses.filter((c) => !store.courseRecords()[c.id]).length >= min
      );
      const courses = path.rungs[ri].courses.filter((c) => !store.courseRecords()[c.id]);
      return { ri, courses };
    }

    it('queues a rung once its last course is celebrated', () => {
      const { ri, courses } = openRung(1);
      courses.forEach((c) => finishVerified(store, c));
      courses.forEach((c) => store.markCelebrated(c.id));
      expect(store.pendingRungCelebrations()).toEqual([`${DEFAULT_PATH_ID}:${ri}`]);
    });

    it('does not queue a rung that still has unfinished courses', () => {
      const { courses } = openRung(2);
      finishVerified(store, courses[0]);
      store.markCelebrated(courses[0].id);
      expect(store.pendingRungCelebrations()).toEqual([]);
    });

    it('forgets a rung once its scene has played', () => {
      const { ri, courses } = openRung(1);
      courses.forEach((c) => finishVerified(store, c));
      courses.forEach((c) => store.markCelebrated(c.id));
      store.markRungCelebrated(`${DEFAULT_PATH_ID}:${ri}`);
      expect(store.pendingRungCelebrations()).toEqual([]);
    });
  });
});

describe('SessionStore company onboarding', () => {
  let store: InstanceType<typeof SessionStore>;

  beforeEach(() => (store = TestBed.inject(SessionStore)));

  it('awards a company course its XP once', () => {
    const before = store.totalXp();
    const xp = COMPANY_COURSES[0].xp;
    expect(store.completeCompanyCourse(COMPANY_COURSES[0].id)).toBe(true);
    expect(store.completeCompanyCourse(COMPANY_COURSES[0].id)).toBe(false);
    expect(store.totalXp()).toBe(before + xp);
  });

  it('awards the XP of every course still to do when onboarding is skipped', () => {
    const [first, ...rest] = COMPANY_COURSES;
    store.completeCompanyCourse(first.id);
    const before = store.totalXp();
    store.skipCompanyOnboarding();
    expect(store.totalXp()).toBe(before + rest.reduce((sum, c) => sum + c.xp, 0));
    expect(store.careerUnlocked()).toBe(true);
  });
});

describe('SessionStore my path', () => {
  let store: InstanceType<typeof SessionStore>;

  beforeEach(() => (store = TestBed.inject(SessionStore)));

  it('has no path of its own until the learner chooses one', () => {
    store.logOut();
    // pathId keeps a default so pages have a path to show; it isn't the learner's yet.
    expect(store.pathId()).toBe(DEFAULT_PATH_ID);
    expect(store.myPathId()).toBeNull();
    store.choosePath(DEFAULT_PATH_ID);
    expect(store.myPathId()).toBe(DEFAULT_PATH_ID);
  });
});

describe('SessionStore daily challenge', () => {
  // The specs are type-checked without Node's types; the runner is Node, though.
  const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } })
    .process.env;
  const zone = env['TZ'];

  afterEach(() => {
    env['TZ'] = zone;
    vi.useRealTimers();
  });

  // The API counts the challenge by its own (UTC) date. Just after midnight in South Africa it's
  // still yesterday in UTC, so yesterday's challenge must still show as done.
  it('goes by the API’s day, not the browser’s local one', () => {
    env['TZ'] = 'Africa/Johannesburg';
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-07T23:30:00Z'));
    expect(new Date().getDate()).toBe(8);

    const store = TestBed.inject(SessionStore);
    store.hydrate(snapshotOf(store, { dailyDoneOn: '2026-12-07' }));
    expect(store.dailyDone()).toBe(true);
    expect(store.completeDailyChallenge(50)).toBe(false);
  });
});
