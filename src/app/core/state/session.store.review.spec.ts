import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { STARTING_LOOK } from '@shared/character-look';
import type { LearnerSnapshot } from '@shared/learner-api';

import { DEFAULT_PATH_ID } from '../data/career-paths.data';
import { COMPANY_COURSES } from '../data/company-courses.data';
import { ApiError } from '../services/api-client';
import { CareerPathsService } from '../services/career-paths.service';
import { LearnerApiService } from '../services/learner-api.service';
import { SessionStore } from './session.store';
import { snapshotOf } from './session.store.testing';

const ADMIN = { id: 1, firstName: 'Ada', lastName: 'Admin', role: 'admin' as const };
const JANE = { id: 2, firstName: 'Jane', lastName: 'Doe', role: 'employee' as const };

/** The API, answering with whatever snapshot the test sets. */
function fakeApi() {
  let current: Partial<LearnerSnapshot> = {};
  const answer = async () => current as LearnerSnapshot;
  return {
    set: (s: Partial<LearnerSnapshot>) => (current = s),
    api: {
      snapshot: vi.fn(answer),
      updateProfile: vi.fn(answer),
      choosePath: vi.fn(answer),
      startCourse: vi.fn(answer),
      requestEnrolment: vi.fn(answer),
      cancelEnrolment: vi.fn(answer),
      submitCompletion: vi.fn(answer),
      certificateUrl: (id: number) => `/c/${id}`,
    },
  };
}

describe('SessionStore', () => {
  let store: InstanceType<typeof SessionStore>;
  let fake: ReturnType<typeof fakeApi>;

  beforeEach(() => {
    localStorage.clear();
    fake = fakeApi();
    TestBed.configureTestingModule({
      providers: [{ provide: LearnerApiService, useValue: fake.api }],
    });
    store = TestBed.inject(SessionStore);
  });

  describe('admin rights', () => {
    it('never treats an employee account as an admin, even with the toggle', () => {
      store.signIn(JANE);
      store.toggleAdmin();
      expect(store.canAdmin()).toBe(false);
      expect(store.isAdmin()).toBe(false);
    });

    it('lets an admin account switch views, and drops the rights when forgotten', () => {
      store.signIn(ADMIN);
      const before = store.isAdmin();
      store.toggleAdmin();
      expect(store.isAdmin()).toBe(!before);
      store.forgetAccount();
      expect(store.canAdmin()).toBe(false);
    });
  });

  describe('loading progress from the API', () => {
    it('shows the signed-in learner’s stored progress', async () => {
      store.signIn(JANE);
      fake.set(snapshotOf(store, { onboarded: true, characterId: 'tinkerer', bonusXp: 400 }));
      await store.load();
      expect(store.loaded()).toBe(true);
      expect(store.onboarded()).toBe(true);
      expect(store.characterId()).toBe('tinkerer');
      expect(store.bonusXp()).toBe(400);
    });

    it('never shows one account’s progress to the next', async () => {
      store.signIn(JANE);
      fake.set(snapshotOf(store, { onboarded: true, bonusXp: 400 }));
      await store.load();
      store.signIn(ADMIN);
      expect(store.loaded()).toBe(false);
      expect(store.onboarded()).toBe(false);
      expect(store.bonusXp()).toBe(0);
    });
  });

  describe('changes', () => {
    beforeEach(async () => {
      store.signIn(JANE);
      fake.set(snapshotOf(store, { onboarded: true }));
      await store.load();
    });

    function openCourse() {
      const path = TestBed.inject(CareerPathsService).byId(DEFAULT_PATH_ID)!;
      return path.rungs.flatMap((r) => r.courses).find((c) => !store.courseRecords()[c.id])!;
    }

    it('lets the server count onboarding and challenge XP', () => {
      store.completeCompanyCourse(COMPANY_COURSES[0].id);
      store.completeWeeklyChallenge(50);
      const sent = (fake.api.updateProfile.mock.calls as unknown as [object][]).map((c) => c[0]);
      expect(sent).toContainEqual({ companyDone: [COMPANY_COURSES[0].id] });
      // The day is the API's: the browser only says the challenge is done.
      expect(sent).toContainEqual({ dailyDone: { xp: 50 } });
      expect(sent.some((c) => c && 'addXp' in c)).toBe(false);
    });

    it('ignores a slow reply that arrives after a newer one', async () => {
      let first!: (s: LearnerSnapshot) => void;
      fake.api.updateProfile.mockImplementationOnce(
        () => new Promise<LearnerSnapshot>((r) => (first = r))
      );
      store.chooseCharacter('tinkerer', STARTING_LOOK);
      fake.set(snapshotOf(store, { onboarded: true, characterId: 'tinkerer' }));
      store.completeOnboarding();
      await vi.waitFor(() => expect(fake.api.updateProfile).toHaveBeenCalledTimes(2));
      await Promise.resolve();
      // The first change's reply comes last, from before onboarding was saved.
      first(snapshotOf(store, { onboarded: false, characterId: 'tinkerer' }));
      await Promise.resolve();
      expect(store.onboarded()).toBe(true);
    });

    it('drops a reply meant for an account that has signed out', async () => {
      let late!: (s: LearnerSnapshot) => void;
      fake.api.snapshot.mockImplementationOnce(
        () => new Promise<LearnerSnapshot>((r) => (late = r))
      );
      const loading = store.load();
      store.signIn(ADMIN);
      late(snapshotOf(store, { onboarded: true, bonusXp: 999 }));
      await loading;
      expect(store.bonusXp()).toBe(0);
    });

    it('sends profile changes to the API', () => {
      store.chooseCharacter('tinkerer', STARTING_LOOK);
      store.earnFeedXp('review');
      expect(fake.api.updateProfile).toHaveBeenCalledWith({
        characterId: 'tinkerer',
        characterLook: STARTING_LOOK,
      });
      // What was done, never an amount: the API decides the XP and caps it.
      expect(fake.api.updateProfile).toHaveBeenCalledWith({ feedXp: 'review' });
    });

    // Progress only comes from the learner's own courses: no placeholder head start.
    it('chooses a path without starting or finishing any course', () => {
      store.skipCompanyOnboarding();
      store.choosePath(DEFAULT_PATH_ID);
      expect(fake.api.choosePath).toHaveBeenCalledWith({ pathId: DEFAULT_PATH_ID });
      expect(store.pathChosen()).toBe(true);
      expect(store.courseRecords()).toEqual({});
      expect(store.signedOff()).toEqual([]);
    });

    it('asks for a course by id; the API takes its title and XP from the catalogue', async () => {
      const course = openCourse();
      const failed = await store.requestEnrolment({
        courseId: course.id,
        reason: 'For a client',
        start: 'Soon',
      });
      expect(failed).toBeNull();
      expect(fake.api.requestEnrolment).toHaveBeenCalledWith({
        courseId: course.id,
        reason: 'For a client',
        start: 'Soon',
      });
    });

    it('passes on the API’s reason when it refuses', async () => {
      fake.api.submitCompletion.mockRejectedValueOnce(
        new ApiError('This course is already waiting for verification.', 409)
      );
      const failed = await store.submitCompletion('c', { kind: 'link', url: 'https://x.test' });
      expect(failed).toBe('This course is already waiting for verification.');
    });

    it('goes back to the stored progress when a change is refused', async () => {
      // Stored: onboarding done and a path chosen, so courses can be started.
      fake.set(
        snapshotOf(store, {
          onboarded: true,
          pathChosen: true,
          companyDone: COMPANY_COURSES.map((c) => c.id),
        })
      );
      await store.load();
      const course = openCourse();
      fake.api.startCourse.mockRejectedValueOnce(new ApiError('No.', 400));
      store.startCourse(course);
      expect(store.courseRecords()[course.id]).toBeDefined();
      await vi.waitFor(() => expect(store.courseRecords()[course.id]).toBeUndefined());
    });
  });

  describe('decisions made since the last visit', () => {
    it('are announced, and verified courses celebrated, once', async () => {
      store.signIn(JANE);
      fake.set(snapshotOf(store));
      await store.load();
      const later = new Date(Date.now() + 60_000).toISOString();
      const unread = store.unreadCount();
      fake.set(
        snapshotOf(store, {
          courseRecords: {
            k8s: {
              title: 'Kubernetes core',
              xp: 600,
              progress: 100,
              finishedOn: later.slice(0, 10),
              completion: {
                id: 9,
                status: 'verified',
                submittedAt: later,
                proof: { kind: 'link', url: 'https://x.test' },
                review: { by: 'Ada Admin', at: later, note: '' },
                history: [],
              },
            },
          },
        })
      );
      await store.load();
      expect(store.pendingCelebrations()).toEqual(['k8s']);
      expect(store.unreadCount()).toBe(unread + 1);
      expect(store.notifications()[0].title).toBe('Course verified');

      // Even with the API's clock ahead of this browser's, a decision is only news once.
      store.markCelebrated('k8s');
      await store.load();
      expect(store.pendingCelebrations()).toEqual([]);
      expect(store.unreadCount()).toBe(unread + 1);
    });
  });

  it('tells a learner signing in on a new browser about the past week, not older news', async () => {
    store.signIn(JANE);
    const recent = new Date(Date.now() - 60_000).toISOString();
    const old = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const request = (courseId: string, at: string) => ({
      id: 1,
      courseId,
      reason: 'r',
      start: 's',
      requestedOn: at.slice(0, 10),
      status: 'approved' as const,
      decision: { by: 'Ada Admin', at, note: '' },
      history: [],
    });
    const unread = store.unreadCount();
    fake.set(
      snapshotOf(store, { enrolmentRequests: [request('new', recent), request('old', old)] })
    );
    await store.load();
    expect(store.unreadCount()).toBe(unread + 1);
    expect(store.notifications()[0].link).toBe('/courses/new');
  });

  describe('personality and character', () => {
    it('clears a character built for another type, and keeps one that still fits', () => {
      store.chooseCharacter('tinkerer', STARTING_LOOK); // INTP
      fake.api.updateProfile.mockClear();

      store.savePersonality({ code: 'INTP', closeCode: null });
      expect(store.characterId()).toBe('tinkerer');
      expect(fake.api.updateProfile).toHaveBeenCalledWith({
        personality: { code: 'INTP', closeCode: null },
      });

      store.savePersonality({ code: 'INTJ', closeCode: null });
      expect(store.characterId()).toBeNull();
      expect(store.characterLook()).toBeNull();
      expect(fake.api.updateProfile).toHaveBeenLastCalledWith({
        personality: { code: 'INTJ', closeCode: null },
        characterId: null,
        characterLook: null,
      });
    });

    it('has nothing to clear before a character is chosen', () => {
      store.savePersonality({ code: 'INTJ', closeCode: null });
      expect(fake.api.updateProfile).toHaveBeenCalledWith({
        personality: { code: 'INTJ', closeCode: null },
      });
    });
  });
});
