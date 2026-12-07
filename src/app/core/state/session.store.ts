import { computed, effect, inject } from '@angular/core';
import {
  patchState,
  signalStore,
  withComputed,
  withHooks,
  withMethods,
  withState,
} from '@ngrx/signals';

import type { UserRole } from '@shared/auth-messages';
import {
  FEED_XP,
  type FeedAction,
  type LearnerSnapshot,
  type NewCompletionProof,
  type PersonalityResult,
  type ProfileChange,
} from '@shared/learner-api';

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
import { ApiError } from '../services/api-client';
import { CareerPathsService } from '../services/career-paths.service';
import { CourseCatalogueService } from '../services/course-catalogue.service';
import { LearnerApiService } from '../services/learner-api.service';
import { latestDecisionAt, newsSince } from '../utils/learner-news.util';
import {
  currentRungIndex,
  forLearner,
  milestoneReady,
  pathPercent,
  rungState,
  seedRecords,
  sortedMilestones,
} from '../utils/path-progress.util';
import { startOfWeek, toIsoDate } from '../utils/date.util';
import { xpFor } from '../utils/tier.util';
import { ToastService } from '../../shared/components/toast/toast.service';

// The learner's progress lives on the API, so admins can review it and their decisions reach the
// learner. This store holds the signed-in learner's copy: changes show at once and are sent to
// the API, whose answer then replaces the copy. Only this browser's view choices stay local.

const STORAGE_KEY = 'skills-ladder.session';

/** How far back a first visit from a browser announces decisions: a week. */
const NEWS_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

export type { UserRole };

type ProgressSlice = Pick<SessionState, 'courseRecords' | 'signedOff' | 'seededPaths'>;

/**
 * Placeholder progress, added once per path the first time it's chosen so a new path isn't
 * empty. The learner's own records win over the seed. Milestones the seed alone reaches count
 * as signed off.
 */
function seedPath(
  path: CareerPath,
  progress: ProgressSlice
): (ProgressSlice & { seed: Record<string, CourseRecord>; reached: string[] }) | null {
  if (progress.seededPaths.includes(path.id)) return null;
  const seed = seedRecords(path);
  // Only the seed counts as signed off; the learner's own work still needs a manager.
  const reached = path.milestones.filter((m) => milestoneReady(path, seed, m)).map((m) => m.id);
  return {
    seed,
    reached,
    courseRecords: { ...seed, ...progress.courseRecords },
    signedOff: [...new Set([...progress.signedOff, ...reached])],
    seededPaths: [...progress.seededPaths, path.id],
  };
}

/** The Monday of the week a YYYY-MM-DD date falls in. */
function weekOfDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return toIsoDate(startOfWeek(new Date(y, m - 1, d)));
}

/** The Monday of the current week, used to tell whether this week's challenge is done. */
function weekOf(): string {
  return toIsoDate(startOfWeek());
}

interface SessionState {
  user: SessionUser;
  /** The signed-in account's id; null before sign in. */
  accountId: number | null;
  /** The signed-in account's role, from the API. Only admins can switch to the admin view. */
  accountRole: UserRole;
  /** The view an admin has chosen in the top bar; ignored for employees. */
  role: UserRole;
  /** The learner's progress has been loaded from the API. */
  loaded: boolean;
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
  /** Courses verified since the learner last looked, waiting for their path tree animation. */
  pendingCelebrations: string[];
  /** Rungs (`<pathId>:<rungIndex>`) finished by a celebrated course, waiting for their scene. */
  pendingRungCelebrations: string[];
  /** The latest enrolment request per course. */
  enrolmentRequests: EnrolmentRequest[];
  onboarded: boolean;
  /** Result of the onboarding personality test; null when skipped. */
  personality: PersonalityResult | null;
  /** Character picked during onboarding; null until chosen. */
  characterId: string | null;
  /** The week (its Monday, YYYY-MM-DD) the weekly challenge was last completed. */
  weeklyDoneOn: string | null;
  /** XP earned on top of lifetime XP: onboarding, challenges, reviews and verified courses. */
  bonusXp: number;
  /**
   * Per account, the newest decision time (API clock) this browser has seen, so only newer
   * decisions are announced. Absent before the account's first sync here.
   */
  syncedAt: Record<string, string>;
  notifications: AppNotification[];
}

/** What this browser keeps between visits: view choices, never progress. */
type PersistedSession = Pick<
  SessionState,
  'role' | 'pendingCelebrations' | 'pendingRungCelebrations' | 'syncedAt'
>;

function readPersisted(): Partial<PersistedSession> {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
  } catch {
    return {};
  }
}

/** The learner's progress before anything is loaded, and after signing out. */
const EMPTY_PROGRESS = {
  loaded: false,
  pathId: DEFAULT_PATH_ID,
  pathChosen: false,
  companyDone: [],
  courseRecords: {},
  signedOff: [],
  seededPaths: [],
  enrolmentRequests: [],
  onboarded: false,
  personality: null,
  characterId: null,
  weeklyDoneOn: null,
  bonusXp: 0,
} satisfies Partial<SessionState>;

const persisted = readPersisted();

const initialState: SessionState = {
  ...EMPTY_PROGRESS,
  user: MOCK_USER,
  accountId: null,
  accountRole: 'employee',
  role: persisted.role ?? 'employee',
  pendingCelebrations: Array.isArray(persisted.pendingCelebrations)
    ? persisted.pendingCelebrations
    : [],
  pendingRungCelebrations: Array.isArray(persisted.pendingRungCelebrations)
    ? persisted.pendingRungCelebrations.filter((k) => typeof k === 'string')
    : [],
  syncedAt: persisted.syncedAt ?? {},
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
    const canAdmin = computed(() => store.accountRole() === 'admin');
    return {
      path,
      /** The account is an admin, whichever view it's using. */
      canAdmin,
      /** An admin account using the admin view. */
      isAdmin: computed(() => canAdmin() && store.role() === 'admin'),
      pendingRequests: computed(() =>
        store.enrolmentRequests().filter((r) => r.status === 'pending')
      ),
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
        () =>
          milestones()
            .filter((m) => store.signedOff().includes(m.id))
            .at(-1) ?? null
      ),
      nextStage: computed(
        () => milestones().find((m) => !store.signedOff().includes(m.id)) ?? null
      ),
      unreadCount: computed(() => store.notifications().filter((n) => n.unread).length),
    };
  }),
  withMethods(
    (
      store,
      paths = inject(CareerPathsService),
      catalogue = inject(CourseCatalogueService),
      api = inject(LearnerApiService),
      toast = inject(ToastService)
    ) => {
      const titleOf = (courseId: string): string =>
        store.courseRecords()[courseId]?.title ?? catalogue.byId(courseId)?.title ?? 'your course';

      /** Takes the API's copy of the learner's progress, and announces decisions made since. */
      // Replies can arrive out of order (each change is its own request, and focus reloads too).
      // Every call is numbered when sent; a reply older than one already shown is dropped, so it
      // can't undo newer changes, and a reply for an account that has since signed out is too.
      let sent = 0;
      let shown = 0;
      const numbered = async (call: () => Promise<LearnerSnapshot>) => {
        const ticket = { n: ++sent, account: store.accountId() };
        return { snapshot: await call(), ticket };
      };
      const current = (ticket: { n: number; account: number | null }): boolean =>
        ticket.account === store.accountId() && ticket.n > shown;

      const hydrate = (snapshot: LearnerSnapshot): void => {
        const key = String(store.accountId() ?? 'guest');
        const seen = store.syncedAt()[key];
        // A first visit from this browser still hears about the past week's decisions.
        const since = seen ?? new Date(Date.now() - NEWS_WINDOW_MS).toISOString();
        const { notices, celebrate } = newsSince(snapshot, since, titleOf);
        patchState(store, {
          loaded: true,
          pathId: snapshot.pathId ?? DEFAULT_PATH_ID,
          pathChosen: snapshot.pathChosen,
          companyDone: snapshot.companyDone,
          courseRecords: snapshot.courseRecords,
          signedOff: snapshot.signedOff,
          seededPaths: snapshot.seededPaths,
          enrolmentRequests: snapshot.enrolmentRequests,
          onboarded: snapshot.onboarded,
          personality: snapshot.personality,
          characterId: snapshot.characterId,
          // The API keeps the date the challenge was last completed; here it counts as that week.
          weeklyDoneOn: snapshot.dailyDoneOn ? weekOfDay(snapshot.dailyDoneOn) : null,
          bonusXp: snapshot.bonusXp,
          // Never backwards, or the next sync would announce the same decisions again.
          syncedAt: {
            ...store.syncedAt(),
            [key]: [seen ?? '', latestDecisionAt(snapshot)].sort().at(-1)!,
          },
          pendingCelebrations: [...new Set([...store.pendingCelebrations(), ...celebrate])],
          notifications: [
            ...notices.map((n, i) => ({
              ...n,
              id: `notice-${Date.now().toString(36)}-${i}`,
              icon: 'message' as const,
              unread: true,
            })),
            ...store.notifications(),
          ],
        });
      };

      /**
       * Sends a change the store already shows. If the API refuses it, the learner is told and
       * the store goes back to what the API holds.
       */
      const apply = ({ snapshot, ticket }: Awaited<ReturnType<typeof numbered>>): void => {
        if (!current(ticket)) return;
        shown = ticket.n;
        hydrate(snapshot);
      };
      const reload = (): Promise<void> => numbered(() => api.snapshot()).then(apply);

      const send = (call: () => Promise<LearnerSnapshot>): void => {
        const account = store.accountId();
        numbered(call)
          .then(apply)
          .catch((error: unknown) => {
            if (!account || account !== store.accountId()) return;
            toast.show(
              error instanceof ApiError ? error.message : 'Your change couldn’t be saved.',
              'info'
            );
            reload().catch(() => undefined);
          });
      };
      const sendProfile = (change: ProfileChange): void => send(() => api.updateProfile(change));

      /** Sends a change that needs the API's answer first; resolves to an error message or null. */
      const ask = async (call: () => Promise<LearnerSnapshot>): Promise<string | null> => {
        try {
          apply(await numbered(call));
          return null;
        } catch (error) {
          return error instanceof ApiError ? error.message : 'Something went wrong. Try again.';
        }
      };

      return {
        hydrate,
        /** Loads the signed-in learner's progress. Keeps what's shown if the API can't answer. */
        async load(): Promise<void> {
          if (!store.accountId()) return;
          try {
            await reload();
          } catch {
            // unreachable or signed out – the auth checks deal with that
          }
        },
        /** The account signed out or its session ended: nothing of theirs stays on screen. */
        forgetAccount(): void {
          patchState(store, { ...EMPTY_PROGRESS, accountId: null, accountRole: 'employee' });
        },
        /** Switches an admin account to the admin view; does nothing for employees. */
        useAdminView(): void {
          if (store.canAdmin()) patchState(store, { role: 'admin' });
        },
        toggleAdmin(): void {
          if (!store.canAdmin()) return;
          patchState(store, { role: store.role() === 'admin' ? 'employee' : 'admin' });
        },
        /**
         * Picks a path. The first one shows placeholder starting progress at once; the API
         * builds the same itself and its copy then replaces this one.
         */
        choosePath(pathId: string): void {
          const path = paths.byId(pathId);
          const seeded =
            path &&
            store.seededPaths().length === 0 &&
            seedPath(path, {
              courseRecords: store.courseRecords(),
              signedOff: store.signedOff(),
              seededPaths: store.seededPaths(),
            });
          if (seeded) {
            const { seed: _seed, reached: _reached, ...progress } = seeded;
            patchState(store, { pathId, pathChosen: true, ...progress });
          } else {
            patchState(store, { pathId, pathChosen: true });
          }
          send(() => api.choosePath({ pathId }));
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
          send(() => api.startCourse(course.id));
        },
        /**
         * Sends proof that a started course is finished. It stays in progress, without XP, until
         * an admin verifies it. Resolves to an error message, or null when it was sent.
         */
        submitCompletion(courseId: string, proof: NewCompletionProof): Promise<string | null> {
          return ask(() => api.submitCompletion(courseId, proof));
        },
        /** The course's path tree animation has played (or was skipped for reduced motion). */
        markCelebrated(courseId: string): void {
          // A course that finishes its rung queues the rung's own scene.
          const path = forLearner(paths.byId(store.pathId())!, store.courseRecords());
          const ri = path.rungs.findIndex((r) => r.courses.some((c) => c.id === courseId));
          const rungDone = ri >= 0 && rungState(store.courseRecords(), path.rungs[ri]) === 'done';
          const key = `${path.id}:${ri}`;
          patchState(store, {
            pendingCelebrations: store.pendingCelebrations().filter((id) => id !== courseId),
            pendingRungCelebrations:
              rungDone && !store.pendingRungCelebrations().includes(key)
                ? [...store.pendingRungCelebrations(), key]
                : store.pendingRungCelebrations(),
          });
        },
        /** The rung's path tree scene has played (or was skipped, or no longer applies). */
        markRungCelebrated(key: string): void {
          patchState(store, {
            pendingRungCelebrations: store.pendingRungCelebrations().filter((k) => k !== key),
          });
        },
        /** Asks an admin for a course. Resolves to an error message, or null when it was sent. */
        requestEnrolment(request: {
          courseId: string;
          reason: string;
          start: string;
        }): Promise<string | null> {
          return ask(() => api.requestEnrolment(request));
        },
        /** Withdraws a pending request; earlier decisions stay on record. */
        cancelEnrolment(courseId: string): Promise<string | null> {
          return ask(() => api.cancelEnrolment(courseId));
        },
        /** Completes an onboarding course and awards its XP once. */
        completeCompanyCourse(courseId: string): boolean {
          const course = COMPANY_COURSES.find((c) => c.id === courseId);
          if (!course || store.companyDone().includes(courseId)) return false;
          patchState(store, {
            companyDone: [...store.companyDone(), courseId],
            bonusXp: store.bonusXp() + course.xp,
          });
          // The server adds the course's XP itself, once.
          sendProfile({ companyDone: [courseId] });
          return true;
        },
        /** Shows a real account's name instead of the placeholder user, and takes its role. */
        signIn(account: {
          id?: number;
          firstName: string;
          lastName: string;
          role: UserRole;
        }): void {
          const initial = (name: string) => Array.from(name.trim())[0]?.toUpperCase() ?? '';
          const switched = account.id !== undefined && account.id !== store.accountId();
          patchState(store, {
            // Another account's progress never shows for this one, even for a moment.
            ...(switched ? EMPTY_PROGRESS : {}),
            accountId: account.id ?? store.accountId(),
            accountRole: account.role,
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
          if (!todo.length) return;
          const xp = todo.reduce((sum, c) => sum + c.xp, 0);
          patchState(store, {
            companyDone: COMPANY_COURSES.map((c) => c.id),
            bonusXp: store.bonusXp() + xp,
          });
          sendProfile({ companyDone: todo.map((c) => c.id) });
        },
        savePersonality(personality: PersonalityResult | null): void {
          patchState(store, { personality });
          sendProfile({ personality });
        },
        chooseCharacter(characterId: string): void {
          patchState(store, { characterId });
          sendProfile({ characterId });
        },
        completeOnboarding(): void {
          patchState(store, { onboarded: true });
          sendProfile({ onboarded: true });
        },
        /** Clears this browser's copy on sign out. The progress itself stays on the API. */
        logOut(): void {
          patchState(store, {
            ...EMPTY_PROGRESS,
            role: 'employee',
            pendingCelebrations: [],
            pendingRungCelebrations: [],
          });
        },
        /** Records this week's challenge; XP is only awarded the first time each week. */
        completeWeeklyChallenge(xp: number): boolean {
          if (store.weeklyDoneOn() === weekOf()) return false;
          patchState(store, { weeklyDoneOn: weekOf(), bonusXp: store.bonusXp() + xp });
          // The server adds the XP itself, once per week, by its own UTC date.
          sendProfile({ dailyDone: { xp } });
          return true;
        },
        restartOnboarding(): void {
          patchState(store, { onboarded: false });
          sendProfile({ onboarded: false });
        },
        /** XP for something done on the team feed; the API's answer applies its daily cap. */
        earnFeedXp(action: FeedAction): void {
          patchState(store, { bonusXp: store.bonusXp() + FEED_XP[action] });
          sendProfile({ feedXp: action });
        },
        markNotificationsRead(): void {
          patchState(store, {
            notifications: store.notifications().map((n) => ({ ...n, unread: false })),
          });
        },
      };
    }
  ),
  withHooks({
    onInit(store) {
      effect(() => {
        const snapshot: PersistedSession = {
          role: store.role(),
          pendingCelebrations: store.pendingCelebrations(),
          pendingRungCelebrations: store.pendingRungCelebrations(),
          syncedAt: store.syncedAt(),
        };
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
        } catch {
          // storage unavailable (private mode) – view choices last until reload
        }
      });
    },
  })
);
