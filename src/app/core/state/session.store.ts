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
import { MOCK_NOTIFICATIONS, MOCK_USER } from '../data/session.data';
import { AppNotification, SessionUser } from '../models';
import { CareerPathsService } from '../services/career-paths.service';
import { pathPercent, rungState } from '../utils/path-progress.util';

const STORAGE_KEY = 'skills-ladder.session';

interface SessionState {
  user: SessionUser;
  /** Path chosen during onboarding. */
  pathId: string;
  onboarded: boolean;
  /** XP earned this session (reviews, comments …) on top of lifetime XP. */
  bonusXp: number;
  notifications: AppNotification[];
}

interface PersistedSession {
  pathId: string;
  onboarded: boolean;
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
  pathId: persisted.pathId ?? DEFAULT_PATH_ID,
  onboarded: persisted.onboarded ?? false,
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
    choosePath(pathId: string): void {
      patchState(store, { pathId });
    },
    completeOnboarding(): void {
      patchState(store, { onboarded: true });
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
          pathId: store.pathId(),
          onboarded: store.onboarded(),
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
