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
import { AppNotification, EnrolmentRequest, SessionUser } from '../models';
import { CareerPathsService } from '../services/career-paths.service';
import { pathPercent, rungState } from '../utils/path-progress.util';
import { PersonalityResult } from '../utils/personality.util';

const STORAGE_KEY = 'skills-ladder.session';

export type UserRole = 'employee' | 'admin';

/** Local calendar date as YYYY-MM-DD, used to tell whether today's challenge is done. */
function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

interface SessionState {
  user: SessionUser;
  /** Placeholder role until auth exists; toggled from the top bar. */
  role: UserRole;
  /** Career path; only meaningful once `pathChosen` is true. */
  pathId: string;
  /** Career paths stay locked until company onboarding is done and a path is picked. */
  pathChosen: boolean;
  /** Ids of finished company onboarding courses. */
  companyDone: string[];
  /** Course enrolment requests waiting for approval. */
  enrolmentRequests: EnrolmentRequest[];
  onboarded: boolean;
  /** Result of the onboarding personality test; null when skipped. */
  personality: PersonalityResult | null;
  /** Character picked during onboarding; null until chosen. */
  characterId: string | null;
  /** Date (YYYY-MM-DD) the daily challenge was last completed. */
  dailyDoneOn: string | null;
  /** XP earned this session (reviews, comments …) on top of lifetime XP. */
  bonusXp: number;
  notifications: AppNotification[];
}

interface PersistedSession {
  role: UserRole;
  pathId: string;
  pathChosen: boolean;
  companyDone: string[];
  enrolmentRequests: EnrolmentRequest[];
  onboarded: boolean;
  personality: PersonalityResult | null;
  characterId: string | null;
  dailyDoneOn: string | null;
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
  enrolmentRequests: persisted.enrolmentRequests ?? [],
  onboarded: persisted.onboarded ?? false,
  personality: persisted.personality ?? null,
  characterId: persisted.characterId ?? null,
  dailyDoneOn: persisted.dailyDoneOn ?? null,
  bonusXp: persisted.bonusXp ?? 0,
  notifications: MOCK_NOTIFICATIONS,
};

/** The signed-in learner: identity, chosen path, onboarding and XP. */
export const SessionStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withComputed((store, paths = inject(CareerPathsService)) => {
    const path = computed(() => paths.byId(store.pathId())!);
    const currentRungIndex = computed(() =>
      Math.max(0, path().rungs.findIndex((_, ri) => rungState(true, ri) === 'progress'))
    );
    return {
      path,
      isAdmin: computed(() => store.role() === 'admin'),
      character: computed(() => CHARACTERS.find((c) => c.id === store.characterId()) ?? null),
      companyDoneCount: computed(
        () => COMPANY_COURSES.filter((c) => store.companyDone().includes(c.id)).length
      ),
      careerUnlocked: computed(() =>
        COMPANY_COURSES.every((c) => store.companyDone().includes(c.id))
      ),
      dailyDone: computed(() => store.dailyDoneOn() === today()),
      fullName: computed(() => `${store.user().firstName} ${store.user().lastName}`),
      totalXp: computed(() => store.user().lifetimeXp + store.bonusXp()),
      pathPercent: computed(() => pathPercent(path(), true)),
      currentRungIndex,
      currentStage: computed(() => path().stages[0]),
      nextStage: computed(() => path().stages[1]),
      unreadCount: computed(() => store.notifications().filter((n) => n.unread).length),
    };
  }),
  withMethods((store) => ({
    toggleAdmin(): void {
      patchState(store, { role: store.role() === 'admin' ? 'employee' : 'admin' });
    },
    choosePath(pathId: string): void {
      patchState(store, { pathId, pathChosen: true });
    },
    requestEnrolment(request: Omit<EnrolmentRequest, 'requestedOn'>): void {
      const others = store.enrolmentRequests().filter((r) => r.courseId !== request.courseId);
      patchState(store, { enrolmentRequests: [...others, { ...request, requestedOn: today() }] });
    },
    cancelEnrolment(courseId: string): void {
      patchState(store, {
        enrolmentRequests: store.enrolmentRequests().filter((r) => r.courseId !== courseId),
      });
    },
    completeCompanyCourse(courseId: string): void {
      if (store.companyDone().includes(courseId)) return;
      patchState(store, { companyDone: [...store.companyDone(), courseId] });
    },
    /** Testing shortcut: marks every company course done. Remove before launch. */
    skipCompanyOnboarding(): void {
      patchState(store, { companyDone: COMPANY_COURSES.map((c) => c.id) });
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
    /** Placeholder sign-out: forgets onboarding choices so the first-run flow starts over. */
    logOut(): void {
      patchState(store, {
        pathId: DEFAULT_PATH_ID,
        pathChosen: false,
        companyDone: [],
        enrolmentRequests: [],
        onboarded: false,
        personality: null,
        characterId: null,
        dailyDoneOn: null,
        bonusXp: 0,
      });
    },
    /** Records today's daily challenge; XP is only awarded the first time each day. */
    completeDailyChallenge(xp: number): boolean {
      if (store.dailyDoneOn() === today()) return false;
      patchState(store, { dailyDoneOn: today(), bonusXp: store.bonusXp() + xp });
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
    onInit(store) {
      effect(() => {
        const snapshot: PersistedSession = {
          role: store.role(),
          pathId: store.pathId(),
          pathChosen: store.pathChosen(),
          companyDone: store.companyDone(),
          enrolmentRequests: store.enrolmentRequests(),
          onboarded: store.onboarded(),
          personality: store.personality(),
          characterId: store.characterId(),
          dailyDoneOn: store.dailyDoneOn(),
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
