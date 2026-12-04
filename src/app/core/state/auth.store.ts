import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';

import type { SignupInput } from '@shared/auth-messages';

import { AuthService, AuthUser, LoginResult, SignupResult } from '../services/auth.service';
import { CourseCatalogueService } from '../services/course-catalogue.service';
import { NotificationsStore } from './notifications.store';
import { SessionStore } from './session.store';

/** How long a successful session check is trusted before the guard asks the API again. */
export const SESSION_RECHECK_MS = 5 * 60 * 1000;

interface AuthState {
  /** The account behind the current session; null when nobody is signed in. */
  user: AuthUser | null;
}

export const AuthStore = signalStore(
  { providedIn: 'root' },
  withState<AuthState>({ user: null }),
  withMethods((store, auth = inject(AuthService), session = inject(SessionStore)) => {
    const notifications = inject(NotificationsStore);
    const catalogue = inject(CourseCatalogueService);
    let restore: Promise<void> | null = null;
    let verifiedAt = 0;
    /**
     * Takes the account, then loads its progress and the catalogue, so pages and guards see
     * them together.
     */
    const setUser = async (user: AuthUser): Promise<void> => {
      verifiedAt = Date.now();
      const changed = store.user()?.id !== user.id;
      patchState(store, { user });
      session.signIn(user);
      // A different account: drop anything left from the last one and fetch this one's bell.
      if (changed) {
        notifications.reset();
        void notifications.load();
      }
      await Promise.all([session.load(), catalogue.load()]);
    };
    return {
      /** Restores the signed-in user from the cookie session, if there is one. */
      loadMe(): Promise<void> {
        restore ??= auth.checkSession().then(async (result) => {
          if (typeof result === 'object') await setUser(result);
        });
        return restore;
      },
      /**
       * The signed-in user, re-checked with the API when the last check is old, so a session that
       * expired or was revoked is noticed on the next navigation. An unreachable API keeps the user.
       * `fresh` always asks the API, for pages where a stale role matters.
       */
      async verify({ fresh = false } = {}): Promise<AuthUser | null> {
        const checkedBefore = verifiedAt;
        await this.loadMe();
        const user = store.user();
        // Restoring the session just asked the API, so that answer is already fresh.
        const justChecked = verifiedAt !== checkedBefore;
        const recent = Date.now() - verifiedAt < SESSION_RECHECK_MS;
        if (!user || justChecked || (!fresh && recent)) return user;
        const result = await auth.checkSession();
        if (result === 'expired') {
          patchState(store, { user: null });
          notifications.reset();
          session.forgetAccount();
          return null;
        }
        if (typeof result === 'object') await setUser(result);
        return store.user();
      },
      async login(email: string, password: string): Promise<LoginResult> {
        const result = await auth.login(email, password);
        if (result.ok) await setUser(result.user);
        return result;
      },
      async signup(input: SignupInput): Promise<SignupResult> {
        const result = await auth.signup(input);
        if (result.ok) await setUser(result.user);
        return result;
      },
      async logout(): Promise<void> {
        await auth.logout();
        patchState(store, { user: null });
        notifications.reset();
        session.forgetAccount();
        restore = Promise.resolve();
      },
    };
  })
);
