import { computed, effect, inject } from '@angular/core';
import {
  patchState,
  signalStore,
  withComputed,
  withHooks,
  withMethods,
  withState,
} from '@ngrx/signals';

import { DEFAULT_PATH_ID } from '../data/career-paths.data';
import { CHARACTERS } from '../data/characters.data';
import { COMPANY_COURSES } from '../data/company-courses.data';
import { MOCK_NOTIFICATIONS, MOCK_USER } from '../data/session.data';
import {
  AppNotification,
  CareerPath,
  CourseRecord,
  EnrolmentRequest,
  PathCourse,
  SessionUser,
} from '../models';
import { CareerPathsService } from '../services/career-paths.service';
import {
  currentRungIndex,
  forLearner,
  milestoneReady,
  pathPercent,
  seedRecords,
  sortedMilestones,
} from '../utils/path-progress.util';
import { startOfWeek, toIsoDate } from '../utils/date.util';
import { xpFor } from '../utils/tier.util';
import { PersonalityResult } from '../utils/personality.util';

const STORAGE_KEY = 'skills-ladder.session';

export type UserRole = 'employee' | 'admin';

type ProgressSlice = Pick<SessionState, 'courseRecords' | 'signedOff' | 'seededPaths'>;

/**
 * Placeholder progress, added once per path the first time it's chosen so a new path isn't
 * empty. The learner's own records win over the seed. Milestones the seed alone reaches count
 * as signed off.
 */
function seedPath(path: CareerPath, progress: ProgressSlice): ProgressSlice | null {
  if (progress.seededPaths.includes(path.id)) return null;
  const seed = seedRecords(path);
  // Only the seed counts as signed off; the learner's own work still needs a manager.
  const reached = path.milestones.filter((m) => milestoneReady(path, seed, m)).map((m) => m.id);
  const courseRecords = { ...seed, ...progress.courseRecords };
  return {
    courseRecords,
    signedOff: [...new Set([...progress.signedOff, ...reached])],
    seededPaths: [...progress.seededPaths, path.id],
  };
}

/** Reads the progress slice off the store's signals. */
function progressOf(store: { [K in keyof ProgressSlice]: () => ProgressSlice[K] }): ProgressSlice {
  return {
    courseRecords: store.courseRecords(),
    signedOff: store.signedOff(),
    seededPaths: store.seededPaths(),
  };
}

/** The Monday of the current week, used to tell whether this week's challenge is done. */
function weekOf(): string {
  return toIsoDate(startOfWeek());
}

interface SessionState {
  user: SessionUser;
  /** Placeholder role until auth exists; toggled from the navbar. */
  role: UserRole;
  /** Career path; only meaningful once `pathChosen` is true. */
  pathId: string;
  /** Career paths stay locked until company onboarding is done and a path is picked. */
  pathChosen: boolean;
  /** Ids of finished company onboarding courses. */
  companyDone: string[];
  /** Career-path courses started or finished, by course id. Kept if a course leaves the ladder. */
  courseRecords: Record<string, CourseRecord>;
  /** Ids of milestones a manager has signed off. */
  signedOff: string[];
  /** Paths that already got their placeholder starting progress. */
  seededPaths: string[];
  /** Courses the learner finished that haven't had their path tree animation yet. */
  pendingCelebrations: string[];
  /** Course enrolment requests waiting for approval. */
  enrolmentRequests: EnrolmentRequest[];
  onboarded: boolean;
  /** Result of the onboarding personality test; null when skipped. */
  personality: PersonalityResult | null;
  /** Character picked during onboarding; null until chosen. */
  characterId: string | null;
  /** The week (its Monday, YYYY-MM-DD) the weekly challenge was last completed. */
  weeklyDoneOn: string | null;
  /** XP earned this session (reviews, comments …) on top of lifetime XP. */
  bonusXp: number;
  notifications: AppNotification[];
}

interface PersistedSession {
  role: UserRole;
  pathId: string;
  pathChosen: boolean;
  companyDone: string[];
  courseRecords: Record<string, CourseRecord>;
  signedOff: string[];
  seededPaths: string[];
  pendingCelebrations: string[];
  enrolmentRequests: EnrolmentRequest[];
  onboarded: boolean;
  personality: PersonalityResult | null;
  characterId: string | null;
  weeklyDoneOn: string | null;
  bonusXp: number;
}

function readPersisted(): Partial<PersistedSession> {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
  } catch {
    return {};
  }
}

const persisted = readPersisted();

const initialState: SessionState = {
  user: MOCK_USER,
  role: persisted.role ?? 'employee',
  pathId: persisted.pathId ?? DEFAULT_PATH_ID,
  pathChosen: persisted.pathChosen ?? false,
  companyDone: persisted.companyDone ?? [],
  courseRecords: persisted.courseRecords ?? {},
  signedOff: persisted.signedOff ?? [],
  seededPaths: persisted.seededPaths ?? [],
  // Older sessions start empty, so courses finished before celebrations existed don't all play.
  pendingCelebrations: persisted.pendingCelebrations ?? [],
  enrolmentRequests: persisted.enrolmentRequests ?? [],
  onboarded: persisted.onboarded ?? false,
  personality: persisted.personality ?? null,
  characterId: persisted.characterId ?? null,
  weeklyDoneOn: persisted.weeklyDoneOn ?? null,
  bonusXp: persisted.bonusXp ?? 0,
  notifications: MOCK_NOTIFICATIONS,
};

/** The signed-in learner: identity, chosen path, onboarding and XP. */
export const SessionStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withComputed((store, paths = inject(CareerPathsService)) => {
    const path = computed(() => forLearner(paths.byId(store.pathId())!, store.courseRecords()));
    const milestones = computed(() => sortedMilestones(path()));
    const careerUnlocked = computed(() =>
      COMPANY_COURSES.every((c) => store.companyDone().includes(c.id))
    );
    return {
      path,
      isAdmin: computed(() => store.role() === 'admin'),
      /** The path the learner chose; null until they pick one (pathId alone is just a default). */
      myPathId: computed(() => (store.pathChosen() ? store.pathId() : null)),
      character: computed(() => CHARACTERS.find((c) => c.id === store.characterId()) ?? null),
      companyDoneCount: computed(
        () => COMPANY_COURSES.filter((c) => store.companyDone().includes(c.id)).length
      ),
      careerUnlocked,
      /** Path trees stay locked until onboarding is done and a path is picked. */
      treeLocked: computed(() => !careerUnlocked() || !store.pathChosen()),
      fullName: computed(() => `${store.user().firstName} ${store.user().lastName}`),
      totalXp: computed(() => store.user().lifetimeXp + store.bonusXp()),
      pathPercent: computed(() => pathPercent(path(), store.courseRecords())),
      /** Courses finished across every path. */
      finishedCount: computed(
        () => Object.values(store.courseRecords()).filter((r) => r.progress === 100).length
      ),
      currentRungIndex: computed(() => currentRungIndex(path(), store.courseRecords())),
      /** Latest milestone signed off on my path; null before the first. */
      currentStage: computed(
        () => milestones().filter((m) => store.signedOff().includes(m.id)).at(-1) ?? null
      ),
      nextStage: computed(
        () => milestones().find((m) => !store.signedOff().includes(m.id)) ?? null
      ),
      unreadCount: computed(() => store.notifications().filter((n) => n.unread).length),
    };
  }),
  withMethods((store, paths = inject(CareerPathsService)) => ({
    toggleAdmin(): void {
      patchState(store, { role: store.role() === 'admin' ? 'employee' : 'admin' });
    },
    choosePath(pathId: string): void {
      const path = paths.byId(pathId);
      const seeded = path && seedPath(path, progressOf(store));
      patchState(store, { pathId, pathChosen: true, ...seeded });
    },
    /**
     * Starts a course on the ladder. Any course can be started, whatever rung it's on, once
     * onboarding is done and a path is chosen.
     */
    startCourse(course: PathCourse): void {
      if (store.treeLocked() || store.courseRecords()[course.id]) return;
      const record: CourseRecord = {
        title: course.title,
        xp: xpFor(course.weight),
        progress: 0,
        finishedOn: null,
      };
      patchState(store, { courseRecords: { ...store.courseRecords(), [course.id]: record } });
    },
    /** Finishes a course and awards its XP once, in whatever order courses are done. */
    finishCourse(course: PathCourse): boolean {
      const existing = store.courseRecords()[course.id];
      if (store.treeLocked() || (existing && existing.progress >= 100)) return false;
      const xp = xpFor(course.weight);
      const record: CourseRecord = { title: course.title, xp, progress: 100, finishedOn: toIsoDate(new Date()) };
      patchState(store, {
        courseRecords: { ...store.courseRecords(), [course.id]: record },
        bonusXp: store.bonusXp() + xp,
        pendingCelebrations: [...store.pendingCelebrations(), course.id],
      });
      return true;
    },
    /** The course's path tree animation has played (or was skipped for reduced motion). */
    markCelebrated(courseId: string): void {
      patchState(store, {
        pendingCelebrations: store.pendingCelebrations().filter((id) => id !== courseId),
      });
    },
    requestEnrolment(request: Omit<EnrolmentRequest, 'requestedOn'>): void {
      const others = store.enrolmentRequests().filter((r) => r.courseId !== request.courseId);
      patchState(store, { enrolmentRequests: [...others, { ...request, requestedOn: toIsoDate(new Date()) }] });
    },
    cancelEnrolment(courseId: string): void {
      patchState(store, {
        enrolmentRequests: store.enrolmentRequests().filter((r) => r.courseId !== courseId),
      });
    },
    /** Completes an onboarding course and awards its XP once. */
    completeCompanyCourse(courseId: string): boolean {
      const course = COMPANY_COURSES.find((c) => c.id === courseId);
      if (!course || store.companyDone().includes(courseId)) return false;
      patchState(store, {
        companyDone: [...store.companyDone(), courseId],
        bonusXp: store.bonusXp() + course.xp,
      });
      return true;
    },
    /** Shows a real account's name instead of the placeholder user. */
    signIn(account: { firstName: string; lastName: string }): void {
      const initial = (name: string) => Array.from(name.trim())[0]?.toUpperCase() ?? '';
      patchState(store, {
        user: {
          ...store.user(),
          firstName: account.firstName,
          lastName: account.lastName,
          initials: initial(account.firstName) + initial(account.lastName),
        },
      });
    },
    /** Testing shortcut: marks every company course done, with its XP. Remove before launch. */
    skipCompanyOnboarding(): void {
      const todo = COMPANY_COURSES.filter((c) => !store.companyDone().includes(c.id));
      patchState(store, {
        companyDone: COMPANY_COURSES.map((c) => c.id),
        bonusXp: store.bonusXp() + todo.reduce((sum, c) => sum + c.xp, 0),
      });
    },
    savePersonality(personality: PersonalityResult | null): void {
      patchState(store, { personality });
    },
    chooseCharacter(characterId: string): void {
      patchState(store, { characterId });
    },
    completeOnboarding(): void {
      patchState(store, { onboarded: true });
    },
    /** Placeholder sign-out: forgets the role and onboarding choices so first-run starts over. */
    logOut(): void {
      patchState(store, {
        role: 'employee',
        pathId: DEFAULT_PATH_ID,
        pathChosen: false,
        companyDone: [],
        courseRecords: {},
        signedOff: [],
        seededPaths: [],
        pendingCelebrations: [],
        enrolmentRequests: [],
        onboarded: false,
        personality: null,
        characterId: null,
        weeklyDoneOn: null,
        bonusXp: 0,
      });
    },
    /** Records this week's challenge; XP is only awarded the first time each week. */
    completeWeeklyChallenge(xp: number): boolean {
      if (store.weeklyDoneOn() === weekOf()) return false;
      patchState(store, { weeklyDoneOn: weekOf(), bonusXp: store.bonusXp() + xp });
      return true;
    },
    restartOnboarding(): void {
      patchState(store, { onboarded: false });
    },
    addXp(amount: number): void {
      patchState(store, { bonusXp: store.bonusXp() + amount });
    },
    markNotificationsRead(): void {
      patchState(store, {
        notifications: store.notifications().map((n) => ({ ...n, unread: false })),
      });
    },
  })),
  withHooks({
    onInit(store, paths = inject(CareerPathsService)) {
      // Learners who chose a path before progress was recorded per course get the seed too.
      if (store.pathChosen()) {
        const path = paths.byId(store.pathId());
        const seeded = path && seedPath(path, progressOf(store));
        if (seeded) patchState(store, seeded);
      }
      effect(() => {
        const snapshot: PersistedSession = {
          role: store.role(),
          pathId: store.pathId(),
          pathChosen: store.pathChosen(),
          companyDone: store.companyDone(),
          courseRecords: store.courseRecords(),
          signedOff: store.signedOff(),
          seededPaths: store.seededPaths(),
          pendingCelebrations: store.pendingCelebrations(),
          enrolmentRequests: store.enrolmentRequests(),
          onboarded: store.onboarded(),
          personality: store.personality(),
          characterId: store.characterId(),
          weeklyDoneOn: store.weeklyDoneOn(),
          bonusXp: store.bonusXp(),
        };
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
        } catch {
          // storage unavailable (private mode) – state stays in memory
        }
      });
    },
  })
);
