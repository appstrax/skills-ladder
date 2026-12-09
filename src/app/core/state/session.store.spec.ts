import { TestBed } from '@angular/core/testing';

import type { OnboardingCourseInput } from '@shared/catalogue';
import type { OnboardingClaim } from '@shared/learner-api';

import { DEFAULT_PATH_ID } from '../data/career-paths.data';
import { SEED_ONBOARDING } from '../data/career-paths.data';
import { ONBOARDING_PATH_ID } from '../data/company-courses.data';
import { CareerPathsService } from '../services/career-paths.service';
import { CatalogueApiService } from '../services/catalogue-api.service';
import { fakeCatalogueApi } from '../services/catalogue-api.testing';
import { CourseCatalogueService } from '../services/course-catalogue.service';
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

  it('has nothing to celebrate just from choosing a path', () => {
    expect(store.courseRecords()).toEqual({});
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
  const SEED_IDS = SEED_ONBOARDING.map((c) => c.id);
  let store: InstanceType<typeof SessionStore>;

  beforeEach(() => (store = TestBed.inject(SessionStore)));

  const claim = (
    status: OnboardingClaim['status'],
    at = '2026-12-08T11:00:00.000Z'
  ): OnboardingClaim => ({
    id: 1,
    status,
    submittedAt: '2026-12-08T10:00:00.000Z',
    steps: [],
    review:
      status === 'pending' ? null : { by: 'Ada', at, note: status === 'rejected' ? 'Blurry.' : '' },
    history: [],
  });
  /** The API's answer once proof for `ids` has been sent, each with `status`. */
  const sent = (ids: string[], status: OnboardingClaim['status'] = 'pending') =>
    Object.fromEntries(ids.map((id) => [id, claim(status)]));

  // Unlocking doesn't wait for an admin to review the proof.
  it('unlocks once proof is sent for every course, before any review', () => {
    store.hydrate(snapshotOf(store, { onboarding: sent(SEED_IDS.slice(0, -1)) }));
    expect(store.careerUnlocked()).toBe(false);
    expect(store.companySentCount()).toBe(SEED_IDS.length - 1);
    store.hydrate(snapshotOf(store, { onboarding: sent(SEED_IDS) }));
    expect(store.careerUnlocked()).toBe(true);
  });

  it('doesn’t count proof that was sent back', () => {
    store.hydrate(snapshotOf(store, { onboarding: sent(SEED_IDS, 'rejected') }));
    expect(store.companySentCount()).toBe(0);
    expect(store.careerUnlocked()).toBe(false);
  });

  // Onboarding is drawn as a path tree, with the same scenes for a verified course.
  it('plays each course’s scene once verified, then Kong’s once every course is', () => {
    store.hydrate(snapshotOf(store, { onboarding: sent(SEED_IDS) }));
    const [first, ...rest] = SEED_IDS;
    store.hydrate(
      snapshotOf(store, {
        companyDone: [first],
        onboarding: { ...sent(SEED_IDS), ...sent([first], 'verified') },
      })
    );
    expect(store.pendingCelebrations()).toEqual([first]);
    store.markCelebrated(first);
    expect(store.pendingRungCelebrations()).toEqual([]);

    store.hydrate(
      snapshotOf(store, { companyDone: SEED_IDS, onboarding: sent(SEED_IDS, 'verified') })
    );
    rest.forEach((id) => store.markCelebrated(id));
    expect(store.pendingRungCelebrations()).toEqual([`${ONBOARDING_PATH_ID}:0`]);
  });

  it('unlocks without XP or scenes when onboarding is skipped', () => {
    const before = store.totalXp();
    store.skipCompanyOnboarding();
    expect(store.careerUnlocked()).toBe(true);
    expect(store.totalXp()).toBe(before);
    expect(store.pendingCelebrations()).toEqual([]);
  });
});

describe('SessionStore onboarding courses an admin adds or archives', () => {
  const SEED_IDS = SEED_ONBOARDING.map((c) => c.id);
  const EXPENSES: OnboardingCourseInput = {
    title: 'Expense claims',
    icon: 'coins',
    summary: 'Claim back what you spend on client work.',
    minutes: 15,
    steps: [
      { title: 'Read the rules', instructions: '', expected: 'You read them.', proof: 'confirm' },
    ],
  };
  let store: InstanceType<typeof SessionStore>;
  let api: CatalogueApiService;

  beforeEach(() => {
    api = fakeCatalogueApi();
    TestBed.configureTestingModule({
      providers: [{ provide: CatalogueApiService, useValue: api }],
    });
    store = TestBed.inject(SessionStore);
  });

  /** An admin adds a course, and this browser's catalogue picks it up. */
  async function addCourse(): Promise<string> {
    const { course } = await api.addOnboarding(EXPENSES);
    await TestBed.inject(CourseCatalogueService).load();
    return course.id;
  }
  const sendProof = (ids: string[]) =>
    store.hydrate(
      snapshotOf(store, {
        onboarding: {
          ...store.onboardingProof(),
          ...Object.fromEntries(
            ids.map((id) => [
              id,
              { id: 1, status: 'pending', submittedAt: '', steps: [], review: null, history: [] },
            ])
          ),
        },
      })
    );

  it('stays unlocked when a course is added after onboarding was finished', async () => {
    store.hydrate(snapshotOf(store, { companyOnboarded: true }));
    await addCourse();
    expect(store.careerUnlocked()).toBe(true);
  });

  it('needs a course added before onboarding was finished', async () => {
    const added = await addCourse();
    sendProof(SEED_IDS);
    expect(store.careerUnlocked()).toBe(false);
    sendProof([added]);
    expect(store.careerUnlocked()).toBe(true);
  });

  it('leaves archived courses out of what onboarding needs', async () => {
    sendProof(SEED_IDS.slice(0, -1));
    await api.setOnboardingArchived(SEED_IDS.at(-1)!, true);
    await TestBed.inject(CourseCatalogueService).load();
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

describe('SessionStore weekly challenge', () => {
  // The specs are type-checked without Node's types; the runner is Node, though.
  const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } })
    .process.env;
  const zone = env['TZ'];
  let store: InstanceType<typeof SessionStore>;

  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-02T10:00:00Z')); // Wednesday
    store = TestBed.inject(SessionStore);
  });

  afterEach(() => {
    env['TZ'] = zone;
    vi.useRealTimers();
  });

  it('awards the XP the first time in a week only', () => {
    const before = store.totalXp();
    expect(store.completeWeeklyChallenge(200)).toBe(true);
    expect(store.completeWeeklyChallenge(200)).toBe(false);
    expect(store.totalXp()).toBe(before + 200);
    expect(store.weeklyDoneOn()).toBe('2026-11-30');
  });

  it('awards again once a new week starts', () => {
    store.completeWeeklyChallenge(200);
    vi.setSystemTime(new Date('2026-12-07T00:05:00Z')); // the next Monday
    expect(store.completeWeeklyChallenge(200)).toBe(true);
    expect(store.weeklyDoneOn()).toBe('2026-12-07');
  });

  it('ignores the old daily field in saved data', () => {
    localStorage.setItem('skills-ladder.session', JSON.stringify({ dailyDoneOn: '2026-12-02' }));
    TestBed.resetTestingModule();
    expect(TestBed.inject(SessionStore).weeklyDoneOn()).toBeNull();
  });

  // The API counts the week by its own (UTC) calendar. Just after Monday midnight in South Africa
  // it's still Sunday in UTC, so that Sunday's challenge still counts for the week before.
  it('goes by the API’s week, not the browser’s local one', () => {
    env['TZ'] = 'Africa/Johannesburg';
    vi.setSystemTime(new Date('2026-12-06T23:30:00Z'));
    expect(new Date().getDate()).toBe(7);

    store.hydrate(snapshotOf(store, { dailyDoneOn: '2026-12-06' }));
    expect(store.weeklyDoneOn()).toBe('2026-11-30');
    expect(store.completeWeeklyChallenge(200)).toBe(false);
  });
});
