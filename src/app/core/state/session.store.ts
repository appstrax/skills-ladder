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
import type { CharacterLook } from '@shared/character-look';
import {
  FEED_XP,
  type FeedAction,
  type LearnerSnapshot,
  type NewCompletionProof,
  type NewOnboardingSubmission,
  type OnboardingClaim,
  type PersonalityResult,
  type ProfileChange,
  type StageRequest,
} from '@shared/learner-api';

import { DEFAULT_PATH_ID } from '../data/career-paths.data';
import { CHARACTERS } from '../data/characters.data';
import { ONBOARDING_PATH_ID } from '../data/company-courses.data';
import { MOCK_USER } from '../data/session.data';
import { CourseRecord, EnrolmentRequest, PathCourse, SessionUser } from '../models';
import { ApiError } from '../services/api-client';
import { CareerPathsService } from '../services/career-paths.service';
import { CourseCatalogueService } from '../services/course-catalogue.service';
import { LearnerApiService } from '../services/learner-api.service';
import {
  currentRungIndex,
  forLearner,
  pathPercent,
  rungState,
  sortedMilestones,
} from '../utils/path-progress.util';
import { utcWeekStart } from '../utils/date.util';
import { xpFor } from '../utils/tier.util';
import { ToastService } from '../../shared/components/toast/toast.service';

// The learner's progress lives on the API, so admins can review it and their decisions reach the
// learner. This store holds the signed-in learner's copy: changes show at once and are sent to
// the API, whose answer then replaces the copy. Only the role toggle stays in this browser.

const STORAGE_KEY = 'skills-ladder.session';

export type { UserRole };

/** The UTC Monday of the week a YYYY-MM-DD date falls in. */
function weekOfDay(day: string): string {
  return utcWeekStart(new Date(`${day}T00:00:00Z`));
}

/** The UTC Monday of the current week, used to tell whether this week's challenge is done. */
function weekOf(): string {
  return utcWeekStart();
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
  /** Onboarding courses an admin verified (their XP is paid), archived ones included. */
  companyDone: string[];
  /** The latest proof sent for each onboarding course, by course id. */
  onboardingProof: Record<string, OnboardingClaim>;
  /** Proof was sent for every onboarding course at some point: later changes don't relock. */
  companyOnboarded: boolean;
  /** Career-path courses started or finished, by course id. Kept if a course leaves the ladder. */
  courseRecords: Record<string, CourseRecord>;
  /** Ids of milestones a manager has signed off. */
  signedOff: string[];
  /** The latest sign-off request per career stage. */
  stageRequests: StageRequest[];
  /** Verified courses waiting for their path tree animation, on whichever device opens next. */
  pendingCelebrations: string[];
  /** Rungs (`<pathId>:<rungIndex>`) finished by a celebrated course, waiting for their scene. */
  pendingRungCelebrations: string[];
  /** Rung indexes folded per path; a path missing here folds its finished rungs. */
  foldedRungs: Record<string, number[]>;
  /** The latest enrolment request per course. */
  enrolmentRequests: EnrolmentRequest[];
  onboarded: boolean;
  /** Result of the onboarding personality test; null until the test is done. */
  personality: PersonalityResult | null;
  /** Character picked during onboarding; null until chosen. */
  characterId: string | null;
  /** How the character is dressed; null for a character chosen before looks existed. */
  characterLook: CharacterLook | null;
  /** The week (its Monday, YYYY-MM-DD) the weekly challenge was last completed. */
  weeklyDoneOn: string | null;
  /** XP earned on top of lifetime XP: onboarding, challenges, reviews and verified courses. */
  bonusXp: number;
}

/** What this browser keeps between visits: the role toggle, never career data. */
type PersistedSession = Pick<SessionState, 'role'>;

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
  onboardingProof: {},
  companyOnboarded: false,
  courseRecords: {},
  signedOff: [],
  stageRequests: [],
  enrolmentRequests: [],
  onboarded: false,
  personality: null,
  characterId: null,
  characterLook: null,
  weeklyDoneOn: null,
  bonusXp: 0,
  pendingCelebrations: [],
  pendingRungCelebrations: [],
  foldedRungs: {},
} satisfies Partial<SessionState>;

const persisted = readPersisted();

const initialState: SessionState = {
  ...EMPTY_PROGRESS,
  user: MOCK_USER,
  accountId: null,
  accountRole: 'employee',
  role: persisted.role ?? 'employee',
};

/** The signed-in learner: identity, chosen path, onboarding and XP. */
export const SessionStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withComputed(
    (store, paths = inject(CareerPathsService), catalogue = inject(CourseCatalogueService)) => {
      const path = computed(() => forLearner(paths.byId(store.pathId())!, store.courseRecords()));
      const milestones = computed(() => sortedMilestones(path()));
      const companyCourses = catalogue.companyCourses;
      /** Onboarding courses with proof sent and not sent back: waiting for review, or verified. */
      const companySent = computed(() => {
        const proof = store.onboardingProof();
        return new Set([
          ...store.companyDone(),
          ...Object.keys(proof).filter((id) => proof[id].status !== 'rejected'),
        ]);
      });
      // Unlocking doesn't wait for an admin: new joiners shouldn't sit locked until a review.
      const careerUnlocked = computed(
        () => store.companyOnboarded() || companyCourses().every((c) => companySent().has(c.id))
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
        /**
         * Who the learner plays as: the character they chose or, until they have built one, the
         * character their personality points to. Null only before the test.
         */
        character: computed(
          () =>
            CHARACTERS.find((c) => c.id === store.characterId()) ??
            CHARACTERS.find((c) => c.code === store.personality()?.code) ??
            null
        ),
        /** The onboarding courses learners do now, in order. */
        companyCourses,
        companySent,
        /** Active onboarding courses with proof sent, whether or not it's been reviewed yet. */
        companySentCount: computed(
          () => companyCourses().filter((c) => companySent().has(c.id)).length
        ),
        careerUnlocked,
        /** Path trees stay locked until onboarding is done and a path is picked; admins can always open them. */
        treeLocked: computed(() => !canAdmin() && (!careerUnlocked() || !store.pathChosen())),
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
      };
    }
  ),
  withMethods(
    (
      store,
      paths = inject(CareerPathsService),
      catalogue = inject(CourseCatalogueService),
      api = inject(LearnerApiService),
      toast = inject(ToastService)
    ) => {
      // Scenes played and folds saved that the API hasn't answered yet. Every snapshot keeps them
      // over its own copy, so a reload racing the save can't replay a scene or undo a fold.
      const playing = { courses: new Set<string>(), rungs: new Set<string>() };
      const queuing = new Set<string>();
      const folding = new Map<string, number[]>();

      /** Takes the API's copy of the learner's progress. */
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
        const rungs = [...new Set([...snapshot.celebrations.rungs, ...queuing])];
        patchState(store, {
          loaded: true,
          pathId: snapshot.pathId ?? DEFAULT_PATH_ID,
          pathChosen: snapshot.pathChosen,
          companyDone: snapshot.companyDone,
          onboardingProof: snapshot.onboarding,
          companyOnboarded: snapshot.companyOnboarded,
          courseRecords: snapshot.courseRecords,
          signedOff: snapshot.signedOff,
          stageRequests: snapshot.stageRequests,
          enrolmentRequests: snapshot.enrolmentRequests,
          onboarded: snapshot.onboarded,
          personality: snapshot.personality,
          characterId: snapshot.characterId,
          characterLook: snapshot.characterLook,
          // The API keeps the date the challenge was last completed; here it counts as that week.
          weeklyDoneOn: snapshot.dailyDoneOn ? weekOfDay(snapshot.dailyDoneOn) : null,
          bonusXp: snapshot.bonusXp,
          pendingCelebrations: snapshot.celebrations.courses.filter(
            (id) => !playing.courses.has(id)
          ),
          pendingRungCelebrations: rungs.filter((key) => !playing.rungs.has(key)),
          foldedRungs: { ...snapshot.foldedRungs, ...Object.fromEntries(folding) },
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

      /**
       * Sends a scene played or a fold, which the store already shows. A failure isn't worth a
       * toast: it stays as shown here until the next reload. `settled` runs once it's answered.
       */
      const sendQuietly = (call: () => Promise<LearnerSnapshot>, settled: () => void): void => {
        if (!store.accountId()) return settled();
        numbered(call)
          .then(apply)
          .catch(() => undefined)
          .finally(settled);
      };
      const forgetUnsent = (): void => {
        playing.courses.clear();
        playing.rungs.clear();
        queuing.clear();
        folding.clear();
      };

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
          forgetUnsent();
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
        /** Picks a path. Progress only ever comes from the learner's own courses. */
        choosePath(pathId: string): void {
          patchState(store, { pathId, pathChosen: true });
          send(() => api.choosePath({ pathId }));
        },
        /**
         * Starts a course on the ladder. Any course can be started, whatever rung it's on.
         */
        startCourse(course: PathCourse): void {
          // Courses wait for company onboarding (admins skip it), whatever rung they are on.
          if ((!store.canAdmin() && !store.careerUnlocked()) || store.courseRecords()[course.id]) return;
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
          // A course that finishes its rung queues the rung's own scene. Onboarding is one rung.
          let key: string;
          let rungDone: boolean;
          const company = catalogue.companyCourses();
          if (company.some((c) => c.id === courseId)) {
            key = `${ONBOARDING_PATH_ID}:0`;
            rungDone = company.every((c) => store.companyDone().includes(c.id));
          } else {
            const path = forLearner(paths.byId(store.pathId())!, store.courseRecords());
            const ri = path.rungs.findIndex((r) => r.courses.some((c) => c.id === courseId));
            rungDone = ri >= 0 && rungState(store.courseRecords(), path.rungs[ri]) === 'done';
            key = `${path.id}:${ri}`;
          }
          // Only a course still waiting queues its rung: one played elsewhere already did.
          const queue = rungDone && store.pendingCelebrations().includes(courseId);
          patchState(store, {
            pendingCelebrations: store.pendingCelebrations().filter((id) => id !== courseId),
            pendingRungCelebrations:
              queue && !store.pendingRungCelebrations().includes(key)
                ? [...store.pendingRungCelebrations(), key]
                : store.pendingRungCelebrations(),
          });
          playing.courses.add(courseId);
          if (queue) queuing.add(key);
          sendQuietly(
            () =>
              api.scenePlayed({
                kind: 'course',
                key: courseId,
                ...(queue ? { queueRung: key } : {}),
              }),
            () => {
              playing.courses.delete(courseId);
              queuing.delete(key);
              // A reload sent after this one may have read the API before it was saved.
              patchState(store, {
                pendingCelebrations: store.pendingCelebrations().filter((id) => id !== courseId),
              });
            }
          );
        },
        /** The rung's path tree scene has played (or was skipped, or no longer applies). */
        markRungCelebrated(key: string): void {
          const drop = () =>
            patchState(store, {
              pendingRungCelebrations: store.pendingRungCelebrations().filter((k) => k !== key),
            });
          drop();
          playing.rungs.add(key);
          sendQuietly(
            () => api.scenePlayed({ kind: 'rung', key }),
            () => {
              playing.rungs.delete(key);
              drop();
            }
          );
        },
        /** Saves the rungs folded on a path, for every device. */
        saveFoldedRungs(pathId: string, rungs: readonly number[]): void {
          const folded = [...new Set(rungs)].sort((a, b) => a - b);
          patchState(store, { foldedRungs: { ...store.foldedRungs(), [pathId]: folded } });
          folding.set(pathId, folded);
          sendQuietly(
            () => api.saveFoldedRungs(pathId, { rungs: folded }),
            () => {
              // A later fold of the same path is still on its way; it settles that one.
              if (folding.get(pathId) !== folded) return;
              folding.delete(pathId);
              patchState(store, { foldedRungs: { ...store.foldedRungs(), [pathId]: folded } });
            }
          );
        },
        /** Asks an admin for a course. Resolves to an error message, or null when it was sent. */
        requestEnrolment(request: {
          courseId: string;
          reason: string;
          start: string;
        }): Promise<string | null> {
          return ask(() => api.requestEnrolment(request));
        },
        /**
         * Asks for a career stage to be signed off, once every course up to it is finished.
         * Resolves to an error message, or null when it was sent.
         */
        requestSignoff(stageId: string): Promise<string | null> {
          return ask(() => api.requestSignoff(stageId));
        },
        /** Withdraws a pending request; earlier decisions stay on record. */
        cancelEnrolment(courseId: string): Promise<string | null> {
          return ask(() => api.cancelEnrolment(courseId));
        },
        /**
         * Sends proof for every step of an onboarding course, for an admin to review. Resolves to
         * an error message, or null when it was sent.
         */
        submitOnboarding(
          courseId: string,
          submission: NewOnboardingSubmission
        ): Promise<string | null> {
          return ask(() => api.submitOnboarding(courseId, submission));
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
        /** Testing shortcut: unlocks the career paths without onboarding proof or its XP. */
        skipCompanyOnboarding(): void {
          patchState(store, { companyOnboarded: true });
          sendProfile({ skipCompanyOnboarding: true });
        },
        /**
         * Saves the personality. A character built for a different type no longer fits it, so
         * that character and its look are cleared, and the learner builds the right one next.
         */
        savePersonality(personality: PersonalityResult | null): void {
          const built = CHARACTERS.find((c) => c.id === store.characterId());
          const stale = !!built && built.code !== personality?.code;
          const cleared = stale ? ({ characterId: null, characterLook: null } as const) : {};
          patchState(store, { personality, ...cleared });
          sendProfile({ personality, ...cleared });
        },
        chooseCharacter(characterId: string, characterLook: CharacterLook): void {
          patchState(store, { characterId, characterLook });
          sendProfile({ characterId, characterLook });
        },
        completeOnboarding(): void {
          patchState(store, { onboarded: true });
          sendProfile({ onboarded: true });
        },
        /** Clears this browser's copy on sign out. The progress itself stays on the API. */
        logOut(): void {
          forgetUnsent();
          patchState(store, { ...EMPTY_PROGRESS, role: 'employee' });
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
      };
    }
  ),
  withHooks({
    onInit(store) {
      effect(() => {
        const snapshot: PersistedSession = { role: store.role() };
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
        } catch {
          // storage unavailable (private mode) – view choices last until reload
        }
      });
    },
  })
);
